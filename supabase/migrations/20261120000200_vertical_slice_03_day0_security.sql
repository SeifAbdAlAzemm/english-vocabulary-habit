-- Milestone 4: explicit reveal read gate and narrowly scoped Day 0 orchestration.
-- No provider enablement, historical rewrite or change to the accepted Slice 03 migration.
begin;
alter table public.coach_calls add column engine_version text check(length(engine_version) between 1 and 100);

-- Both direct column SELECT and the invoker view must obey explicit reveal.
alter policy call_owner on public.coach_calls using(user_id=(select auth.uid()) and
  (stage='evaluate' or exists(select 1 from public.coach_workflows w
    where w.id=workflow_id and w.user_id=coach_calls.user_id and w.correction_revealed_at is not null)));

-- Explicit owner-checked snapshot. Before reveal, correction data never leaves PostgreSQL.
-- Safe transport metadata remains available for reload/retry without exposing leases.
create function public.coach_day0_state(p_word uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v public.words; w public.coach_workflows; s public.study_sessions;
  e public.coach_calls; c public.coach_calls; latest public.coach_calls;
begin
  select * into v from public.words where id=p_word and user_id=auth.uid();
  if not found then raise exception 'Owned saved word required' using errcode='42501'; end if;
  select * into strict s from public.study_sessions where id=v.session_id and user_id=v.user_id;
  select * into w from public.coach_workflows where day0_word_id=v.id and user_id=v.user_id and purpose='day0';
  if w.id is not null then
    select * into e from public.coach_calls where id=w.evaluation_call_id and user_id=v.user_id and status='accepted' and stage='evaluate';
    if w.correction_revealed_at is not null then
      select * into c from public.coach_calls where id=w.correction_call_id and user_id=v.user_id and status='accepted' and stage='correct';
    end if;
    select * into latest from public.coach_calls where workflow_id=w.id and user_id=v.user_id order by started_at desc,id desc limit 1;
  end if;
  return jsonb_build_object(
    'word',jsonb_build_object('id',v.id,'target',v.target,'first_sentence',v.first_sentence),
    'session',jsonb_build_object('id',s.id,'status',s.status,'type',s.session_type),
    'fixture_id',coach_private.policy()->>'fixture_id',
    'workflow',case when w.id is null then null else jsonb_build_object('id',w.id,
      'evaluation_call_id',w.evaluation_call_id,'correction_call_id',w.correction_call_id,
      'choice_kind',w.choice_kind,'second_sentence',w.second_sentence,'chosen_at',w.chosen_at,
      'correction_revealed_at',w.correction_revealed_at) end,
    'evaluation',case when e.id is null then null else jsonb_build_object('score',e.score,'reason',e.reason,'hints',e.hints,'issues',e.issues) end,
    'provenance',case when e.id is null then null else jsonb_build_object('mode',e.mode,'provider',e.provider,'model',e.model,
      'prompt_version',e.prompt_version,'rubric_version',e.rubric_version,'schema_version',e.schema_version,'engine_version',e.engine_version) end,
    'correction',case when c.id is null then null else jsonb_strip_nulls(jsonb_build_object('corrected_version',c.corrected_version,
      'explanation',c.explanation,'pattern',c.pattern,'alternative',c.alternative)) end,
    'transport',case when latest.id is null then null else jsonb_build_object('stage',latest.stage,
      'status',case when latest.status='running' and latest.expires_at<=statement_timestamp() then 'expired' else latest.status end,
      'error_class',latest.error_class) end);
end $$;
revoke all on function public.coach_day0_state(uuid) from public,anon,authenticated,service_role;
grant execute on function public.coach_day0_state(uuid) to authenticated;

create or replace function public.coach_claim(p_user uuid,p_workflow uuid,p_stage text,p_key uuid,p_timezone text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.coach_workflows; c public.coach_calls; cfg jsonb:=coach_private.policy(); today date:=public.learner_today(p_timezone);
  calls integer; spent numeric; attempts integer; accepted uuid; now_at timestamptz:=clock_timestamp();
begin
  -- A stage-specific prompt map is optional; legacy policies retain their exact behavior.
  if cfg ? 'prompt_versions' then cfg:=cfg || jsonb_build_object('prompt_version',cfg->'prompt_versions'->>p_stage); end if;
  -- A fixed UTC billing day prevents caller timezone changes resetting quotas.
  today:=public.learner_today('UTC');
  if p_user is null or p_key is null or p_stage is null or p_stage not in ('evaluate','correct') then raise exception 'Invalid claim' using errcode='23514'; end if;
  -- Physical owner-wide writes fence stale repeatable-read snapshots across
  -- workflows. The trigger preserves logical revisions on these no-op writes;
  -- do not skip the writes or narrow them to the requested workflow only.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,3));
  update public.coach_workflows set revision=revision where user_id=p_user;
  select * into w from public.coach_workflows where id=p_workflow and user_id=p_user for update;
  if not found then raise exception 'Owned workflow required' using errcode='42501'; end if;
  accepted:=case when p_stage='evaluate' then w.evaluation_call_id else w.correction_call_id end;
  if accepted is not null then return jsonb_build_object('status','accepted','call_id',accepted); end if;
  select * into c from public.coach_calls where user_id=p_user and request_key=p_key;
  if found then
    if c.workflow_id<>p_workflow or c.stage<>p_stage then raise exception 'Idempotency conflict' using errcode='23514'; end if;
    if c.status='running' and c.expires_at<=now_at then
      update public.coach_calls set status='expired',finished_at=clock_timestamp() where id=c.id returning * into c;
    end if;
    return jsonb_build_object('status',c.status,'call_id',c.id,'lease_token',case when c.status='running' then c.lease_token end);
  end if;
  select * into c from public.coach_calls where workflow_id=w.id and stage=p_stage and status='running';
  if found and c.expires_at>now_at then return jsonb_build_object('status','in_progress','call_id',c.id); end if;
  if found then update public.coach_calls set status='expired',finished_at=clock_timestamp() where id=c.id; end if;
  if cfg->>'mode' not in ('mock','live') or cfg->>'mode' is null or not coalesce((cfg->>'enabled')::boolean,false) then return jsonb_build_object('status','configuration_missing'); end if;
  if cfg->>'mode'='live' and (not coalesce((cfg->>'approved')::boolean,false) or cfg->>'model' is null) then return jsonb_build_object('status','configuration_missing'); end if;
  if (cfg->>'max_calls')::integer is null or (cfg->>'max_stage_attempts')::integer is null or (cfg->>'daily_spend')::numeric is null
    or (cfg->>'reserve_cost')::numeric is null or (cfg->>'lease_ms')::integer is null or (cfg->>'timeout_ms')::integer is null
    or (cfg->>'max_output_tokens')::integer is null or (cfg->>'lease_ms')::integer <= (cfg->>'timeout_ms')::integer
    or (cfg->>'reserve_cost')::numeric<0 or (cfg->>'daily_spend')::numeric<0 then return jsonb_build_object('status','configuration_missing'); end if;
  select count(*),coalesce(sum(reserved_cost),0) into calls,spent from public.coach_calls where user_id=p_user and budget_date=today;
  select count(*) into attempts from public.coach_calls where workflow_id=w.id and stage=p_stage;
  if calls>=(cfg->>'max_calls')::integer or attempts>=(cfg->>'max_stage_attempts')::integer
    or spent+(cfg->>'reserve_cost')::numeric>(cfg->>'daily_spend')::numeric then return jsonb_build_object('status','budget_exhausted'); end if;
  insert into public.coach_calls(workflow_id,user_id,stage,request_key,attempt_number,expires_at,budget_date,budget_timezone,mode,provider,model,
    prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost,engine_version)
    values(w.id,p_user,p_stage,p_key,attempts+1,clock_timestamp()+((cfg->>'lease_ms')::integer*interval '1 millisecond'),today,'UTC',
      cfg->>'mode',cfg->>'provider',cfg->>'model',cfg->>'prompt_version',cfg->>'rubric_version',cfg->>'schema_version',
      (cfg->>'timeout_ms')::integer,(cfg->>'max_output_tokens')::integer,(cfg->>'reserve_cost')::numeric,cfg->>'engine_version') returning * into c;
  return jsonb_build_object('status','claimed','call_id',c.id,'lease_token',c.lease_token,
    'configuration',jsonb_build_object('mode',c.mode,'provider',c.provider,'model',c.model,
      'prompt_version',c.prompt_version,'rubric_version',c.rubric_version,'schema_version',c.schema_version,
      'engine_version',c.engine_version,'timeout_ms',c.timeout_ms,'max_output_tokens',c.max_output_tokens));
end $$;

commit;
