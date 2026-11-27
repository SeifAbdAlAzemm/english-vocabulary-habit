-- Slice 03 / Milestone 2. Additive persistence only; no provider or UI.
begin;
create schema coach_private;
revoke all on schema coach_private from public, anon, authenticated, service_role;

-- Deployment defaults deliberately authorize neither mock nor live calls.
-- Only an administrator may replace this policy following approval. Tests replace
-- it exclusively in a freshly created disposable database with synthetic limits.
create function coach_private.policy() returns jsonb language sql stable set search_path='' as $$
  select '{}'::jsonb
$$;

create function public.production_normalize_v1(p_text text) returns text
language sql immutable strict set search_path='' as $$
  select btrim(regexp_replace(btrim(regexp_replace(
    translate(translate(normalize(p_text,NFKC), '‘’“”‐‑–—', E'\'\'""----'),
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),
    U&'[\0009-\000D\0020\0085\00A0\1680\2000-\200A\2028\2029\202F\205F\3000]+', ' ', 'g')),
    '[.!? ]+$','','g'))
$$;

create function coach_private.similarity(p_a text,p_b text) returns numeric
language plpgsql immutable set search_path='' as $$
declare a text[]:=string_to_array(public.production_normalize_v1(p_a),' ');
  b text[]:=string_to_array(public.production_normalize_v1(p_b),' ');
  prev integer[]; curr integer[];
begin
  if cardinality(a)<5 or cardinality(b)<5 then return 0; end if;
  prev:=array(select generate_series(0,cardinality(b)));
  for i in 1..cardinality(a) loop
    curr:=array[i];
    for j in 1..cardinality(b) loop
      curr:=array_append(curr,least(curr[j]+1,prev[j+1]+1,prev[j]+case when a[i]=b[j] then 0 else 1 end));
    end loop;
    prev:=curr;
  end loop;
  return 1-prev[cardinality(b)+1]::numeric/greatest(cardinality(a),cardinality(b));
end $$;

create function coach_private.classify(p_word uuid,p_sentence text) returns jsonb
language plpgsql stable set search_path='' as $$
declare w public.words; ref text; kind text; best text:='no_match'; matches text[]:='{}'::text[]; candidate text;
begin
  select * into strict w from public.words where id=p_word;
  candidate:=public.production_normalize_v1(p_sentence);
  if candidate is null or length(candidate)=0 or length(p_sentence)>5000 then
    return jsonb_build_object('classification','invalid','references','[]'::jsonb);
  end if;
  foreach kind in array array['day0','source_example'] loop
    ref:=case when kind='day0' then w.first_sentence else w.source_example end;
    if p_sentence=ref then best:='exact'; matches:=array_append(matches,kind);
    elsif candidate=public.production_normalize_v1(ref) then
      if best<>'exact' then best:='normalized'; end if; matches:=array_append(matches,kind);
    elsif coach_private.similarity(p_sentence,ref)>=0.85 then
      if best='no_match' then best:='near'; end if; matches:=array_append(matches,kind);
    end if;
  end loop;
  return jsonb_build_object('classification',best,'references',to_jsonb(matches));
end $$;

alter table public.review_productions add constraint production_owner_key unique(attempt_id,user_id);

create table public.coach_workflows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check(purpose in ('day0','day7')),
  day0_word_id uuid, day7_attempt_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  revision integer not null default 0,
  evaluation_call_id uuid, correction_call_id uuid,
  choice_kind text check(choice_kind in ('second_attempt','cant_correct','no_correction_needed')),
  second_sentence text check(length(btrim(second_sentence)) between 1 and 5000),
  choice_key uuid, chosen_at timestamptz, choice_timezone text, choice_date date,
  correction_revealed_at timestamptz, reveal_timezone text, reveal_date date,
  unique(id,user_id), unique(day0_word_id), unique(day7_attempt_id), unique(user_id,choice_key),
  foreign key(day0_word_id,user_id) references public.words(id,user_id) on delete cascade,
  foreign key(day7_attempt_id,user_id) references public.review_productions(attempt_id,user_id) on delete cascade,
  check((purpose='day0' and day0_word_id is not null and day7_attempt_id is null)
    or (purpose='day7' and day0_word_id is null and day7_attempt_id is not null)),
  check((choice_kind is null and second_sentence is null and choice_key is null and chosen_at is null and choice_timezone is null and choice_date is null)
    or (choice_kind is not null and choice_key is not null and chosen_at is not null and choice_timezone is not null and choice_date is not null
      and ((choice_kind='second_attempt' and second_sentence is not null) or (choice_kind<>'second_attempt' and second_sentence is null)))),
  check(purpose='day0' or (choice_kind is null and correction_call_id is null and correction_revealed_at is null)),
  check((correction_revealed_at is null and reveal_timezone is null and reveal_date is null)
    or (correction_revealed_at is not null and reveal_timezone is not null and reveal_date is not null))
);

create table public.coach_calls (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null, user_id uuid not null,
  stage text not null check(stage in ('evaluate','correct')),
  request_key uuid not null, attempt_number integer not null check(attempt_number>0),
  lease_token uuid not null default gen_random_uuid(),
  started_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
  budget_date date not null, budget_timezone text not null,
  status text not null default 'running' check(status in ('running','accepted','failed','expired','stale')),
  finished_at timestamptz,
  error_class text check(error_class in ('timeout','rate_limited','provider_unavailable','refusal','incomplete','invalid_output','configuration_missing','commit_failed')),
  mode text not null check(mode in ('mock','live')),
  provider text not null, model text not null, prompt_version text not null, rubric_version text not null, schema_version text not null,
  timeout_ms integer not null check(timeout_ms>0), max_output_tokens integer not null check(max_output_tokens>0),
  reserved_cost numeric(20,8) not null check(reserved_cost>=0),
  score smallint check(score in (0,1,2)), reason text check(length(btrim(reason)) between 1 and 2000),
  hints text[], issues text[], corrected_version text check(length(btrim(corrected_version)) between 1 and 5000),
  explanation text check(length(btrim(explanation)) between 1 and 3000),
  pattern text check(length(pattern)<=1000), alternative text check(length(alternative)<=5000),
  provider_request_id text check(length(provider_request_id)<=200),
  input_tokens integer check(input_tokens>=0), output_tokens integer check(output_tokens>=0),
  unique(id,workflow_id,user_id), unique(user_id,request_key), unique(workflow_id,stage,attempt_number),
  foreign key(workflow_id,user_id) references public.coach_workflows(id,user_id) on delete cascade,
  check(expires_at>started_at),
  check((status='running' and finished_at is null) or (status<>'running' and finished_at is not null)),
  check((status='failed' and error_class is not null) or (status<>'failed' and error_class is null)),
  check((status='accepted' and ((stage='evaluate' and score is not null and reason is not null and hints is not null and issues is not null
       and cardinality(hints)<=2 and corrected_version is null and explanation is null and pattern is null and alternative is null)
    or (stage='correct' and score is null and reason is null and hints is null and issues is null and corrected_version is not null and explanation is not null)))
    or (status<>'accepted' and score is null and reason is null and hints is null and issues is null and corrected_version is null and explanation is null and pattern is null and alternative is null))
);
create unique index coach_one_running on public.coach_calls(workflow_id,stage) where status='running';
create unique index coach_one_accepted on public.coach_calls(workflow_id,stage) where status='accepted';
create index coach_budget on public.coach_calls(user_id,budget_date);
-- Deferred circular references validate atomic commit; cascading goes only from
-- original -> workflow -> calls. NO ACTION checks see the final cascade result.
alter table public.coach_workflows add constraint accepted_evaluation_fk
  foreign key(evaluation_call_id,id,user_id) references public.coach_calls(id,workflow_id,user_id) deferrable initially deferred;
alter table public.coach_workflows add constraint accepted_correction_fk
  foreign key(correction_call_id,id,user_id) references public.coach_calls(id,workflow_id,user_id) deferrable initially deferred;

create table public.day0_recalls (
  word_id uuid primary key, user_id uuid not null, session_id uuid not null,
  recall text not null check(recall in ('remembered','forgot')),
  attempted_at timestamptz not null default clock_timestamp(), actual_date date not null, timezone text not null,
  timing_class text not null check(timing_class in ('same_day_session_practice','delayed_session_practice')),
  revealed_at timestamptz, reveal_date date, reveal_timezone text,
  acknowledged_at timestamptz, acknowledgment_date date, acknowledgment_timezone text,
  foreign key(word_id,user_id) references public.words(id,user_id) on delete cascade,
  foreign key(session_id,user_id) references public.study_sessions(id,user_id) on delete cascade,
  check((revealed_at is null and reveal_date is null and reveal_timezone is null)
    or (revealed_at is not null and revealed_at>=attempted_at and reveal_date is not null and reveal_timezone is not null)),
  check((acknowledged_at is null and acknowledgment_date is null and acknowledgment_timezone is null)
    or (acknowledged_at is not null and acknowledged_at>=revealed_at and revealed_at is not null and acknowledgment_date is not null and acknowledgment_timezone is not null))
);
create table public.production_checks (
  attempt_id uuid not null, user_id uuid not null, comparison_version integer not null default 1 check(comparison_version=1),
  classification text not null check(classification in ('exact','normalized','near','no_match','invalid')),
  reference_kinds text[] not null,
  checked_at timestamptz not null default clock_timestamp(), historical boolean not null,
  near_confirmed_at timestamptz,
  primary key(attempt_id,comparison_version),
  foreign key(attempt_id,user_id) references public.review_productions(attempt_id,user_id) on delete cascade deferrable initially deferred,
  check(reference_kinds <@ array['day0','source_example']::text[]),
  check(historical or classification not in ('exact','normalized','invalid')),
  check(historical or classification<>'near' or near_confirmed_at is not null)
);

alter table public.coach_workflows enable row level security;
alter table public.coach_calls enable row level security;
alter table public.day0_recalls enable row level security;
alter table public.production_checks enable row level security;
create policy workflow_owner on public.coach_workflows for select to authenticated using(user_id=(select auth.uid()));
create policy call_owner on public.coach_calls for select to authenticated using(user_id=(select auth.uid()));
create policy recall_owner on public.day0_recalls for select to authenticated using(user_id=(select auth.uid()));
create policy check_owner on public.production_checks for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.coach_workflows,public.coach_calls,public.day0_recalls,public.production_checks from public,anon,authenticated,service_role;
grant select on public.coach_workflows,public.day0_recalls,public.production_checks to authenticated;
-- Token, internal policy reservation and request key are deliberately not readable.
grant select(id,workflow_id,user_id,stage,status,started_at,finished_at,error_class,mode,provider,model,prompt_version,rubric_version,schema_version,
  score,reason,hints,issues,corrected_version,explanation,pattern,alternative,input_tokens,output_tokens) on public.coach_calls to authenticated;
create view public.coach_results with(security_invoker=true) as
  select id,workflow_id,user_id,stage,status,started_at,finished_at,error_class,mode,provider,model,prompt_version,rubric_version,schema_version,
    score,reason,hints,issues,corrected_version,explanation,pattern,alternative,input_tokens,output_tokens from public.coach_calls;
revoke all on public.coach_results from public,anon,authenticated,service_role;
grant select on public.coach_results to authenticated;

create function coach_private.guard_workflow() returns trigger language plpgsql set search_path='' as $$
declare c public.coach_calls; original text;
begin
  if tg_op='INSERT' then
    if new.evaluation_call_id is not null or new.correction_call_id is not null or new.choice_kind is not null or new.correction_revealed_at is not null or new.revision<>0 then
      raise exception 'Workflow must start empty' using errcode='23514'; end if;
    if new.purpose='day7' and not exists(select 1 from public.review_attempts a join public.review_obligations o
      on o.word_id=a.word_id and o.user_id=a.user_id and o.due_date=a.scheduled_date and o.checkpoint=7
      where a.id=new.day7_attempt_id and a.user_id=new.user_id) then raise exception 'Not a Day +7 source' using errcode='23514'; end if;
    return new;
  end if;
  if row(new.id,new.user_id,new.purpose,new.day0_word_id,new.day7_attempt_id,new.created_at)
    is distinct from row(old.id,old.user_id,old.purpose,old.day0_word_id,old.day7_attempt_id,old.created_at) then
    raise exception 'Workflow identity immutable' using errcode='23514'; end if;
  if (old.evaluation_call_id is not null and new.evaluation_call_id is distinct from old.evaluation_call_id)
    or (old.correction_call_id is not null and new.correction_call_id is distinct from old.correction_call_id)
    or (old.choice_kind is not null and row(new.choice_kind,new.second_sentence,new.choice_key,new.chosen_at,new.choice_timezone,new.choice_date)
      is distinct from row(old.choice_kind,old.second_sentence,old.choice_key,old.chosen_at,old.choice_timezone,old.choice_date))
    or (old.correction_revealed_at is not null and row(new.correction_revealed_at,new.reveal_date,new.reveal_timezone)
      is distinct from row(old.correction_revealed_at,old.reveal_date,old.reveal_timezone)) then
    raise exception 'Accepted workflow evidence immutable' using errcode='23514'; end if;
  if new.evaluation_call_id is not null then
    select * into c from public.coach_calls where id=new.evaluation_call_id and workflow_id=new.id and user_id=new.user_id and stage='evaluate' and status='accepted';
    if not found then raise exception 'Accepted evaluation required' using errcode='23514'; end if;
  end if;
  if new.choice_kind is not null then
    if new.evaluation_call_id is null or (new.choice_kind='no_correction_needed' and c.score<>2) then raise exception 'Invalid learner gate' using errcode='23514'; end if;
    if new.choice_kind='second_attempt' then
      select first_sentence into original from public.words where id=new.day0_word_id;
      if length(public.production_normalize_v1(new.second_sentence))=0 or public.production_normalize_v1(original)=public.production_normalize_v1(new.second_sentence) then raise exception 'Independent second attempt required' using errcode='23514'; end if;
    end if;
  end if;
  if new.correction_call_id is not null and (new.choice_kind is null or not exists(select 1 from public.coach_calls
    where id=new.correction_call_id and workflow_id=new.id and user_id=new.user_id and stage='correct' and status='accepted')) then raise exception 'Gated correction required' using errcode='23514'; end if;
  if new.correction_revealed_at is not null and new.correction_call_id is null then raise exception 'Correction missing' using errcode='23514'; end if;
  if old.choice_kind is null and new.choice_kind is not null then
    new.chosen_at:=clock_timestamp(); perform public.learner_today(new.choice_timezone);
    new.choice_date:=(new.chosen_at at time zone new.choice_timezone)::date;
  end if;
  if old.correction_revealed_at is null and new.correction_revealed_at is not null then
    new.correction_revealed_at:=clock_timestamp(); perform public.learner_today(new.reveal_timezone);
    new.reveal_date:=(new.correction_revealed_at at time zone new.reveal_timezone)::date;
  end if;
  -- Quota fencing deliberately performs physical no-op UPDATEs. Keep their
  -- MVCC conflicts, but do not invalidate logical learner-edit revisions.
  new.revision:=old.revision+case when (to_jsonb(new)-'revision') is distinct from (to_jsonb(old)-'revision') then 1 else 0 end;
  return new;
end $$;
create trigger coach_workflow_guard before insert or update on public.coach_workflows for each row execute function coach_private.guard_workflow();

create function coach_private.guard_call() returns trigger language plpgsql set search_path='' as $$
declare w public.coach_workflows; item text;
begin
  select * into strict w from public.coach_workflows where id=new.workflow_id and user_id=new.user_id;
  if new.stage='correct' and (w.purpose<>'day0' or w.evaluation_call_id is null or w.choice_kind is null) then raise exception 'Correction gate missing' using errcode='23514'; end if;
  if tg_op='INSERT' then
    if new.status<>'running' then raise exception 'Call starts running' using errcode='23514'; end if;
  else
    if old.status<>'running' or (to_jsonb(new)-array['status','finished_at','error_class','score','reason','hints','issues','corrected_version','explanation','pattern','alternative','provider_request_id','input_tokens','output_tokens'])
      is distinct from (to_jsonb(old)-array['status','finished_at','error_class','score','reason','hints','issues','corrected_version','explanation','pattern','alternative','provider_request_id','input_tokens','output_tokens']) then
      raise exception 'Call identity or terminal evidence immutable' using errcode='23514'; end if;
    if new.status='running' then raise exception 'Call must become terminal' using errcode='23514'; end if;
    if new.status='accepted' and clock_timestamp()>=old.expires_at then raise exception 'Expired claim' using errcode='55000'; end if;
  end if;
  foreach item in array coalesce(new.hints,'{}') loop
    if item is null or length(btrim(item)) not between 1 and 1000 then raise exception 'Invalid hint' using errcode='23514'; end if;
  end loop;
  if not coalesce(new.issues,'{}') <@ array['meaning','missing_target','part_of_speech','collocation','grammar','naturalness','ambiguous']::text[] then raise exception 'Invalid issue tag' using errcode='23514'; end if;
  return new;
end $$;
create trigger coach_call_guard before insert or update on public.coach_calls for each row execute function coach_private.guard_call();
create trigger production_check_immutable before update on public.production_checks for each row execute function public.reject_review_evidence_change();

create function public.coach_open(p_user uuid,p_purpose text,p_source uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if p_user is null then raise exception 'Owner required' using errcode='42501'; end if;
  if p_purpose='day0' and not exists(select 1 from public.words where id=p_source and user_id=p_user)
    or p_purpose='day7' and not exists(select 1 from public.review_productions where attempt_id=p_source and user_id=p_user)
    or p_purpose is null or p_purpose not in ('day0','day7') then raise exception 'Owned source required' using errcode='42501'; end if;
  insert into public.coach_workflows(user_id,purpose,day0_word_id,day7_attempt_id)
    values(p_user,p_purpose,case when p_purpose='day0' then p_source end,case when p_purpose='day7' then p_source end)
    on conflict do nothing returning id into result;
  if result is null then select id into result from public.coach_workflows where user_id=p_user and
    (day0_word_id=p_source and purpose='day0' or day7_attempt_id=p_source and purpose='day7'); end if;
  return result;
end $$;

create function public.coach_claim(p_user uuid,p_workflow uuid,p_stage text,p_key uuid,p_timezone text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.coach_workflows; c public.coach_calls; cfg jsonb:=coach_private.policy(); today date:=public.learner_today(p_timezone);
  calls integer; spent numeric; attempts integer; accepted uuid; now_at timestamptz:=clock_timestamp();
begin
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
    prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost)
    values(w.id,p_user,p_stage,p_key,attempts+1,clock_timestamp()+((cfg->>'lease_ms')::integer*interval '1 millisecond'),today,'UTC',
      cfg->>'mode',cfg->>'provider',cfg->>'model',cfg->>'prompt_version',cfg->>'rubric_version',cfg->>'schema_version',
      (cfg->>'timeout_ms')::integer,(cfg->>'max_output_tokens')::integer,(cfg->>'reserve_cost')::numeric) returning * into c;
  return jsonb_build_object('status','claimed','call_id',c.id,'lease_token',c.lease_token);
end $$;

create function public.coach_finish(p_user uuid,p_call uuid,p_token uuid,p_result jsonb,p_error text default null,p_usage jsonb default '{}') returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.coach_calls; w public.coach_workflows; keys text[];
begin
  select * into c from public.coach_calls where id=p_call and user_id=p_user;
  if not found then raise exception 'Owned call required' using errcode='42501'; end if;
  select * into w from public.coach_workflows where id=c.workflow_id and user_id=p_user for update;
  select * into c from public.coach_calls where id=p_call and user_id=p_user for update;
  if p_token is null or c.lease_token<>p_token then raise exception 'Claim token invalid' using errcode='42501'; end if;
  if c.status='accepted' then return c.id; end if;
  if c.status<>'running' or c.expires_at<=clock_timestamp() then raise exception 'Stale claim' using errcode='55000'; end if;
  if p_error is not null then
    if p_result is not null then raise exception 'Failure cannot include result' using errcode='23514'; end if;
    update public.coach_calls set status='failed',error_class=p_error,finished_at=clock_timestamp() where id=c.id;
    return c.id;
  end if;
  if p_result is null or jsonb_typeof(p_result)<>'object' or p_usage is null or jsonb_typeof(p_usage)<>'object' then raise exception 'Structured result required' using errcode='23514'; end if;
  keys:=case when c.stage='evaluate' then array['score','reason','hints','issues'] else array['corrected_version','explanation','pattern','alternative'] end;
  if exists(select 1 from jsonb_object_keys(p_result) k where not k=any(keys))
    or exists(select 1 from jsonb_object_keys(p_usage) k where not k=any(array['request_id','input_tokens','output_tokens'])) then raise exception 'Unexpected output fields' using errcode='23514'; end if;
  if c.stage='evaluate' then
    if jsonb_typeof(p_result->'score') is distinct from 'number' or p_result->>'score' not in ('0','1','2')
      or jsonb_typeof(p_result->'reason') is distinct from 'string' or jsonb_typeof(p_result->'hints') is distinct from 'array'
      or jsonb_typeof(p_result->'issues') is distinct from 'array'
      or exists(select 1 from jsonb_array_elements(p_result->'hints') h where jsonb_typeof(h)<>'string')
      or exists(select 1 from jsonb_array_elements(p_result->'issues') h where jsonb_typeof(h)<>'string') then raise exception 'Invalid evaluation' using errcode='23514'; end if;
    update public.coach_calls set status='accepted',finished_at=clock_timestamp(),score=(p_result->>'score')::smallint,reason=p_result->>'reason',
      hints=array(select jsonb_array_elements_text(p_result->'hints')),issues=array(select jsonb_array_elements_text(p_result->'issues')),
      provider_request_id=p_usage->>'request_id',input_tokens=(p_usage->>'input_tokens')::integer,output_tokens=(p_usage->>'output_tokens')::integer where id=c.id;
    update public.coach_workflows set evaluation_call_id=c.id where id=w.id;
  else
    if jsonb_typeof(p_result->'corrected_version') is distinct from 'string' or jsonb_typeof(p_result->'explanation') is distinct from 'string' then raise exception 'Invalid correction' using errcode='23514'; end if;
    if (p_result ? 'pattern' and jsonb_typeof(p_result->'pattern') not in ('string','null'))
      or (p_result ? 'alternative' and jsonb_typeof(p_result->'alternative') not in ('string','null')) then raise exception 'Invalid optional correction fields' using errcode='23514'; end if;
    update public.coach_calls set status='accepted',finished_at=clock_timestamp(),corrected_version=p_result->>'corrected_version',explanation=p_result->>'explanation',
      pattern=p_result->>'pattern',alternative=p_result->>'alternative',provider_request_id=p_usage->>'request_id',
      input_tokens=(p_usage->>'input_tokens')::integer,output_tokens=(p_usage->>'output_tokens')::integer where id=c.id;
    update public.coach_workflows set correction_call_id=c.id where id=w.id;
  end if;
  return c.id;
end $$;

create function public.coach_choose(p_workflow uuid,p_key uuid,p_kind text,p_sentence text,p_timezone text) returns uuid
language plpgsql security definer set search_path='' as $$
declare w public.coach_workflows;
begin
  select * into w from public.coach_workflows where id=p_workflow and user_id=auth.uid() for update;
  if not found then raise exception 'Owned workflow required' using errcode='42501'; end if;
  if w.choice_kind is not null then
    if w.choice_key=p_key and w.choice_kind=p_kind and w.second_sentence is not distinct from p_sentence then return w.id; end if;
    raise exception 'Choice already recorded' using errcode='23514';
  end if;
  if p_key is null or p_kind is null then raise exception 'Explicit choice required' using errcode='23514'; end if;
  update public.coach_workflows set choice_key=p_key,choice_kind=p_kind,second_sentence=p_sentence,chosen_at=clock_timestamp(),choice_timezone=p_timezone,choice_date=public.learner_today(p_timezone) where id=w.id;
  return w.id;
end $$;
create function public.coach_reveal(p_workflow uuid,p_timezone text) returns uuid
language plpgsql security definer set search_path='' as $$
declare w public.coach_workflows;
begin
  select * into w from public.coach_workflows where id=p_workflow and user_id=auth.uid() for update;
  if not found then raise exception 'Owned workflow required' using errcode='42501'; end if;
  if w.correction_revealed_at is not null then return w.id; end if;
  update public.coach_workflows set correction_revealed_at=clock_timestamp(),reveal_timezone=p_timezone,reveal_date=public.learner_today(p_timezone) where id=w.id;
  return w.id;
end $$;

create function coach_private.guard_recall() returns trigger language plpgsql set search_path='' as $$
declare w public.words;
begin
  select * into strict w from public.words where id=new.word_id and user_id=new.user_id;
  if w.session_id<>new.session_id then raise exception 'Original session required' using errcode='23514'; end if;
  if tg_op='INSERT' then
    new.attempted_at:=clock_timestamp(); perform public.learner_today(new.timezone);
    new.actual_date:=(new.attempted_at at time zone new.timezone)::date;
    if new.actual_date<w.learn_date then raise exception 'Practice cannot precede learning date' using errcode='23514'; end if;
    new.timing_class:=case when new.actual_date=w.learn_date then 'same_day_session_practice' else 'delayed_session_practice' end;
    if new.revealed_at is not null or new.acknowledged_at is not null then raise exception 'Recall must precede reveal' using errcode='23514'; end if;
  else
    if (to_jsonb(new)-array['revealed_at','reveal_date','reveal_timezone','acknowledged_at','acknowledgment_date','acknowledgment_timezone'])
      is distinct from (to_jsonb(old)-array['revealed_at','reveal_date','reveal_timezone','acknowledged_at','acknowledgment_date','acknowledgment_timezone'])
      or (old.revealed_at is not null and row(new.revealed_at,new.reveal_date,new.reveal_timezone) is distinct from row(old.revealed_at,old.reveal_date,old.reveal_timezone))
      or (old.acknowledged_at is not null and row(new.acknowledged_at,new.acknowledgment_date,new.acknowledgment_timezone) is distinct from row(old.acknowledged_at,old.acknowledgment_date,old.acknowledgment_timezone)) then
      raise exception 'First practice evidence immutable' using errcode='23514'; end if;
    if new.revealed_at is not null and old.revealed_at is null then
      new.revealed_at:=clock_timestamp(); perform public.learner_today(new.reveal_timezone);
      new.reveal_date:=(new.revealed_at at time zone new.reveal_timezone)::date;
    end if;
    if new.acknowledged_at is not null and old.acknowledged_at is null then
      if old.revealed_at is null then raise exception 'Reveal before acknowledgment' using errcode='23514'; end if;
      new.acknowledged_at:=clock_timestamp(); perform public.learner_today(new.acknowledgment_timezone);
      new.acknowledgment_date:=(new.acknowledged_at at time zone new.acknowledgment_timezone)::date;
    end if;
  end if;
  return new;
end $$;
create trigger day0_recall_guard before insert or update on public.day0_recalls for each row execute function coach_private.guard_recall();

create function public.day0_practice(p_session uuid,p_version integer,p_word uuid,p_step text,p_recall text,p_timezone text) returns uuid
language plpgsql security definer set search_path='' as $$
declare s public.study_sessions; r public.day0_recalls;
begin
  select * into s from public.study_sessions where id=p_session and user_id=auth.uid() for update;
  if not found or not exists(select 1 from public.words where id=p_word and user_id=auth.uid() and session_id=p_session) then raise exception 'Owned source session required' using errcode='42501'; end if;
  select * into r from public.day0_recalls where word_id=p_word and user_id=auth.uid();
  if p_step='recall' and r.word_id is not null then
    if r.recall is distinct from p_recall then raise exception 'First recall already saved' using errcode='23514'; end if;
    return p_word;
  end if;
  if p_step='reveal' and r.revealed_at is not null or p_step='acknowledge' and r.acknowledged_at is not null then return p_word; end if;
  if s.status<>'draft' or s.session_type<>'learning' then raise exception 'Active learning session required' using errcode='55000'; end if;
  if p_version is null or p_version<>s.version then raise exception 'Draft changed elsewhere' using errcode='40001'; end if;
  perform public.learner_today(p_timezone);
  if p_step='recall' then
    if exists(select 1 from public.words w where w.session_id=s.id and not exists(select 1 from public.coach_workflows f where f.day0_word_id=w.id and f.correction_revealed_at is not null)) then
      raise exception 'Finish word feedback first' using errcode='23514'; end if;
    insert into public.day0_recalls(word_id,user_id,session_id,recall,actual_date,timezone,timing_class)
      values(p_word,auth.uid(),s.id,p_recall,public.learner_today(p_timezone),p_timezone,'same_day_session_practice');
  elsif p_step='reveal' then
    if r.word_id is null then raise exception 'Recall required' using errcode='23514'; end if;
    update public.day0_recalls set revealed_at=clock_timestamp(),reveal_timezone=p_timezone where word_id=p_word;
  elsif p_step='acknowledge' then
    if r.revealed_at is null then raise exception 'Reveal required' using errcode='23514'; end if;
    update public.day0_recalls set acknowledged_at=clock_timestamp(),acknowledgment_timezone=p_timezone where word_id=p_word;
  else raise exception 'Unknown practice step' using errcode='23514'; end if;
  update public.study_sessions set version=version where id=s.id;
  return p_word;
end $$;

create function coach_private.guard_production() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.review_attempts; result jsonb;
begin
  select * into strict a from public.review_attempts where id=new.attempt_id and user_id=new.user_id;
  if not a.requires_sentence then return new; end if;
  result:=coach_private.classify(a.word_id,new.first_sentence);
  if result->>'classification' in ('exact','normalized','invalid') then raise exception 'Independent production required' using errcode='23514'; end if;
  if result->>'classification'='near' and not exists(select 1 from public.production_checks
    where attempt_id=a.id and not historical and classification='near' and near_confirmed_at is not null) then
    raise exception 'Review near-match warning first' using errcode='23514'; end if;
  return new;
end $$;
create trigger slice03_production_guard before insert on public.review_productions for each row execute function coach_private.guard_production();

create function coach_private.record_production_check() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.review_attempts; result jsonb;
begin
  select * into strict a from public.review_attempts where id=new.attempt_id and user_id=new.user_id;
  if a.requires_sentence and not exists(select 1 from public.production_checks where attempt_id=a.id and comparison_version=1) then
    result:=coach_private.classify(a.word_id,new.first_sentence);
    insert into public.production_checks(attempt_id,user_id,classification,reference_kinds,historical)
      values(a.id,a.user_id,result->>'classification',array(select jsonb_array_elements_text(result->'references')),false) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger slice03_production_check after insert on public.review_productions for each row execute function coach_private.record_production_check();

create function coach_private.try_production(p_attempt uuid,p_user uuid,p_sentence text,p_confirm boolean default false) returns text
language plpgsql set search_path='' as $$
declare a public.review_attempts; result jsonb;
begin
  select * into strict a from public.review_attempts where id=p_attempt and user_id=p_user for update;
  if exists(select 1 from public.review_productions where attempt_id=a.id) then return 'saved'; end if;
  if exists(select 1 from public.review_reveals where attempt_id=a.id) then raise exception 'Production must precede reveal' using errcode='23514'; end if;
  if p_sentence is null then return 'missing'; end if;
  if a.requires_sentence then
    result:=coach_private.classify(a.word_id,p_sentence);
    if result->>'classification' in ('exact','normalized','invalid') then return 'production_rejected'; end if;
    if result->>'classification'='near' and not coalesce(p_confirm,false) then return 'near_confirmation_required'; end if;
    insert into public.production_checks(attempt_id,user_id,classification,reference_kinds,historical,near_confirmed_at)
      values(a.id,p_user,result->>'classification',array(select jsonb_array_elements_text(result->'references')),false,
        case when result->>'classification'='near' then clock_timestamp() end);
  end if;
  insert into public.review_productions(attempt_id,user_id,first_sentence) values(a.id,p_user,p_sentence);
  return 'saved';
end $$;

create function public.annotate_production(p_user uuid,p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  select coach_private.classify(a.word_id,p.first_sentence) into result from public.review_productions p
    join public.review_attempts a on a.id=p.attempt_id and a.user_id=p.user_id where p.attempt_id=p_attempt and p.user_id=p_user;
  if not found then raise exception 'Owned production required' using errcode='42501'; end if;
  insert into public.production_checks(attempt_id,user_id,classification,reference_kinds,historical)
    values(p_attempt,p_user,result->>'classification',array(select jsonb_array_elements_text(result->'references')),true) on conflict do nothing;
end $$;

-- Keep deployed practice qualification verbatim behind the new learning branch.
alter function public.session_has_completion_evidence(uuid) rename to slice02_session_has_completion_evidence;
create function public.session_has_completion_evidence(p_id uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select coalesce((select case when s.session_type<>'learning' then public.slice02_session_has_completion_evidence(p_id)
    else
      (select count(*) from public.words w where w.session_id=s.id and w.user_id=s.user_id)=s.chosen_words
      and not exists(select 1 from public.review_attempts a where a.session_id=s.id and not public.review_attempt_is_complete(a.id))
      and not exists(select 1 from public.review_schedule r where r.user_id=s.user_id and r.due_date<=s.local_date and not r.completed)
      and not exists(select 1 from public.words w where w.session_id=s.id and not exists(
        select 1 from public.coach_workflows f join public.day0_recalls q on q.word_id=w.id and q.user_id=w.user_id
        where f.day0_word_id=w.id and f.user_id=w.user_id and f.correction_revealed_at is not null and q.acknowledged_at is not null))
    end from public.study_sessions s where s.id=p_id and s.user_id=auth.uid()),false)
$$;

alter table public.study_sessions add column completion_date date;
alter table public.study_sessions add column completion_timezone text;
create function coach_private.guard_session_metadata() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.completion_date is not null or new.completion_timezone is not null then raise exception 'No completion metadata on draft' using errcode='23514'; end if;
  elsif old.status='draft' and new.status='completed' then
    if new.session_type='learning' and new.chosen_words<>(select count(*) from public.words where session_id=new.id and user_id=new.user_id) then
      raise exception 'Selected count must match actual learning' using errcode='23514'; end if;
    new.completion_timezone:=coalesce(new.completion_timezone,'UTC');
    perform public.learner_today(new.completion_timezone);
    new.completion_date:=(new.closed_at at time zone new.completion_timezone)::date;
  elsif row(new.completion_date,new.completion_timezone) is distinct from row(old.completion_date,old.completion_timezone) then
    raise exception 'Completion attribution is controlled' using errcode='23514';
  end if;
  if new.draft ? 'learning' then
    if jsonb_typeof(new.draft->'learning') is distinct from 'object' then raise exception 'Invalid learning draft' using errcode='23514'; end if;
    if new.draft->'learning' ? 'connected_paragraph' and (jsonb_typeof(new.draft->'learning'->'connected_paragraph') is distinct from 'string'
      or length(new.draft->'learning'->>'connected_paragraph')>5000) then raise exception 'Invalid paragraph' using errcode='23514'; end if;
  end if;
  return new;
end $$;
create trigger slice03_session_metadata before insert or update on public.study_sessions for each row execute function coach_private.guard_session_metadata();

create function public.complete_learning_session(p_session uuid,p_version integer,p_intervals jsonb,p_timezone text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare s public.study_sessions;
begin
  select * into s from public.study_sessions where id=p_session and user_id=auth.uid() for update;
  if not found then raise exception 'Owned session required' using errcode='42501'; end if;
  if s.status='completed' then return s.id; end if;
  if s.session_type<>'learning' or p_version is null or s.version<>p_version then raise exception 'Invalid learning snapshot' using errcode='40001'; end if;
  update public.study_sessions set status='completed',intervals=p_intervals,completion_timezone=p_timezone where id=s.id;
  return s.id;
end $$;

-- D06: defend direct insertion as well as the existing save RPC.
create function coach_private.guard_word_session() returns trigger language plpgsql set search_path='' as $$
declare s public.study_sessions;
begin
  select * into strict s from public.study_sessions where id=new.session_id and user_id=new.user_id;
  if s.session_type='review' then raise exception 'Start a separate learning session' using errcode='42501'; end if;
  if s.session_type='learning' and exists(select 1 from public.review_schedule r where r.user_id=new.user_id
    and r.due_date<=greatest(s.local_date,new.learn_date) and not r.completed) then
    raise exception 'Review due words before new learning' using errcode='23514'; end if;
  if s.session_type='learning' and new.learn_date<>s.local_date and extract(dow from new.learn_date) in (5,6)
    and (s.draft->'learning'->>'exceptional_date') is distinct from new.learn_date::text then
    raise exception 'Current-day exceptional consent required' using errcode='42501'; end if;
  return new;
end $$;
create trigger slice03_word_session before insert on public.words for each row execute function coach_private.guard_word_session();

-- New wizard acquisition endpoint: actual current local date + current due gate.
-- Legacy save_session_word retains its accepted manual learning-date interface.
create function public.save_learning_word(p_session uuid,p_version integer,p_word jsonb,p_intervals jsonb,p_timezone text,p_exceptional boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare s public.study_sessions; today date:=public.learner_today(p_timezone); result uuid; learning jsonb; remaining_draft jsonb;
begin
  select * into s from public.study_sessions where id=p_session and user_id=auth.uid() for update;
  if not found then raise exception 'Owned session required' using errcode='42501'; end if;
  select id into result from public.words where id=(p_word->>'id')::uuid and session_id=s.id and user_id=auth.uid();
  if found then return result; end if;
  if s.status<>'draft' or s.session_type<>'learning' then raise exception 'Active regular learning required' using errcode='55000'; end if;
  if p_version is null or s.version<>p_version then raise exception 'Stale draft' using errcode='40001'; end if;
  if p_exceptional is null or (p_word->>'learn_date')::date is distinct from today then raise exception 'Confirm actual learning day' using errcode='23514'; end if;
  if extract(dow from today) in (5,6) and not p_exceptional then raise exception 'Choose exceptional learning today' using errcode='42501'; end if;
  if exists(select 1 from public.review_schedule where user_id=auth.uid() and due_date<=today and not completed) then raise exception 'Review current due words first' using errcode='23514'; end if;
  learning:=coalesce(s.draft->'learning','{}'::jsonb)||jsonb_build_object('action_timezone',p_timezone,'exceptional_date',case when p_exceptional then today::text end);
  update public.study_sessions set draft=jsonb_set(draft,'{learning}',learning),exceptional_learning=(s.exceptional_learning or p_exceptional) where id=s.id returning * into s;
  remaining_draft:=s.draft;
  -- The legacy save clears its single-word draft. Restore unrelated recovery,
  -- review and wizard state atomically; clear word fields only for this ID.
  if remaining_draft->>'id'=p_word->>'id' then
    remaining_draft:=remaining_draft-array['id','target','learn_date','meaning','part_of_speech','source_example','source_url','context','word_family','synonym','first_sentence','stage'];
  end if;
  result:=public.save_session_word(s.id,s.version,p_word,p_intervals);
  update public.study_sessions set draft=remaining_draft where id=s.id;
  return result;
end $$;

create or replace function public.record_review(p_id uuid,p_session_id uuid,p_version integer,p_word_id uuid,p_scheduled_date date,p_recall text,p_sentence text,p_timezone text,p_intervals jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.study_sessions; a public.review_attempts; needs_sentence boolean; today date:=public.learner_today(p_timezone);
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into s from public.study_sessions where id=p_session_id and user_id=auth.uid() for update;
  if not found then raise exception 'Session not found' using errcode='42501'; end if;
  -- Serialize official cards across sessions as well as within this session.
  perform 1 from public.words where id=p_word_id and user_id=auth.uid() for update;
  if not found then raise exception 'Word not found' using errcode='42501'; end if;
  select * into a from public.review_attempts where user_id=auth.uid() and
    (id=p_id or (word_id=p_word_id and scheduled_date=p_scheduled_date)) order by attempted_at limit 1;
  if found then
    if a.word_id<>p_word_id or a.scheduled_date is distinct from p_scheduled_date then raise exception 'Attempt identity conflict' using errcode='23514'; end if;
    return a.id; -- Immutable first result; missing production has a separate RPC.
  end if;
  if s.status<>'draft' then raise exception 'Session is closed' using errcode='55000'; end if;
  if p_version is null or s.version<>p_version then raise exception 'Draft changed elsewhere' using errcode='40001'; end if;
  if p_scheduled_date is not null and (p_scheduled_date>today or not exists(select 1 from public.review_obligations where word_id=p_word_id and user_id=auth.uid() and due_date=p_scheduled_date)) then
    raise exception 'Review is not due' using errcode='23514';
  end if;
  needs_sentence:=exists(select 1 from public.review_obligations where word_id=p_word_id and due_date=p_scheduled_date and checkpoint=7);
  insert into public.review_attempts(id,user_id,session_id,word_id,scheduled_date,recall,actual_date,timezone,requires_sentence)
    values(p_id,auth.uid(),s.id,p_word_id,p_scheduled_date,p_recall,today,p_timezone,needs_sentence);
  if p_sentence is not null then
    perform coach_private.try_production(p_id,auth.uid(),p_sentence,false);
  end if;
  if p_recall='forgot' then
    insert into public.review_obligations(user_id,word_id,kind,due_date) values(auth.uid(),p_word_id,'remedial',today+1) on conflict do nothing;
  end if;
  update public.study_sessions set intervals=p_intervals where id=s.id;
  return p_id;
end;
$$;
create or replace function public.finish_review_feedback(p_attempt_id uuid,p_session_id uuid,p_version integer,p_sentence text,p_acknowledge boolean,p_timezone text)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.review_attempts; s public.study_sessions; today date:=public.learner_today(p_timezone);
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into a from public.review_attempts where id=p_attempt_id and user_id=auth.uid();
  if not found then raise exception 'Attempt not found' using errcode='42501'; end if;
  select * into s from public.study_sessions where id=p_session_id and user_id=auth.uid() for update;
  if not found then raise exception 'Session not found' using errcode='42501'; end if;
  if p_version is null or s.version<>p_version then raise exception 'Draft changed elsewhere' using errcode='40001'; end if;
  if s.status<>'draft' then raise exception 'Session is closed' using errcode='55000'; end if;
  perform 1 from public.review_attempts where id=a.id for update;
  if p_sentence is not null then
    if exists(select 1 from public.review_reveals where attempt_id=a.id) and not exists(select 1 from public.review_productions where attempt_id=a.id) then
      raise exception 'A first independent sentence must precede answer reveal' using errcode='23514';
    end if;
    perform coach_private.try_production(a.id,auth.uid(),p_sentence,false);
  end if;
  if p_acknowledge then
    if not exists(select 1 from public.review_reveals where attempt_id=a.id) then
      raise exception 'Reveal and check the answer first' using errcode='23514';
    end if;
    if a.requires_sentence and not exists(select 1 from public.review_productions where attempt_id=a.id) then
      raise exception 'Independent Day +7 sentence is still required' using errcode='23514';
    end if;
    insert into public.review_feedback(attempt_id,user_id,session_id,actual_date) values(a.id,auth.uid(),s.id,today) on conflict do nothing;
  end if;
  update public.study_sessions set version=version where id=s.id;
end;
$$;

-- New clients use a structured outcome; legacy UUID callers remain compatible.
-- Both paths preserve recall when production is rejected, and leave reveal gated.
create function public.record_review_checked(p_id uuid,p_session_id uuid,p_version integer,p_word_id uuid,p_scheduled_date date,p_recall text,p_sentence text,p_timezone text,p_intervals jsonb,p_confirm_near boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare aid uuid; result text; s public.study_sessions;
begin
  select * into s from public.study_sessions where id=p_session_id and user_id=auth.uid() for update;
  if not found then raise exception 'Owned session required' using errcode='42501'; end if;
  if not exists(select 1 from public.review_productions p join public.review_attempts a on a.id=p.attempt_id
    where a.user_id=auth.uid() and a.word_id=p_word_id and (a.id=p_id or a.scheduled_date=p_scheduled_date)) then
    if s.status<>'draft' then raise exception 'Active draft required for production' using errcode='55000'; end if;
    if p_version is null or s.version<>p_version then raise exception 'Stale draft' using errcode='40001'; end if;
  end if;
  aid:=public.record_review(p_id,p_session_id,p_version,p_word_id,p_scheduled_date,p_recall,null,p_timezone,p_intervals);
  result:=coach_private.try_production(aid,auth.uid(),p_sentence,p_confirm_near);
  return jsonb_build_object('attempt_id',aid,'production_status',result);
end $$;
create function public.save_review_production(p_attempt uuid,p_session uuid,p_version integer,p_sentence text,p_timezone text,p_confirm_near boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result text;
begin
  -- Existing function checks owner, active session/version, and writes parent.
  perform public.finish_review_feedback(p_attempt,p_session,p_version,null,false,p_timezone);
  result:=coach_private.try_production(p_attempt,auth.uid(),p_sentence,p_confirm_near);
  return jsonb_build_object('attempt_id',p_attempt,'production_status',result);
end $$;

-- Enforce terminal accepted references even against privileged SQL paths.
create function coach_private.check_accepted_link() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='accepted' and not exists(select 1 from public.coach_workflows w where w.id=new.workflow_id and w.user_id=new.user_id
    and case when new.stage='evaluate' then w.evaluation_call_id=new.id else w.correction_call_id=new.id end) then
    raise exception 'Accepted call must be linked atomically' using errcode='23514'; end if;
  return null;
end $$;
create constraint trigger coach_accepted_link after insert or update on public.coach_calls deferrable initially deferred
  for each row execute function coach_private.check_accepted_link();

do $$
declare f record;
begin
  for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='coach_private' loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
  end loop;
  for f in select p.oid::regprocedure signature,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('production_normalize_v1','coach_open','coach_claim','coach_finish','coach_choose','coach_reveal',
      'day0_practice','annotate_production','session_has_completion_evidence','complete_learning_session','record_review_checked','save_review_production','save_learning_word') loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
    if f.proname in ('coach_open','coach_claim','coach_finish','annotate_production') then
      execute format('grant execute on function %s to service_role',f.signature);
    else execute format('grant execute on function %s to authenticated',f.signature); end if;
  end loop;
end $$;
commit;
