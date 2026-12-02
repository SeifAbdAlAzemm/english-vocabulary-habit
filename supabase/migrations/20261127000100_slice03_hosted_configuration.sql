-- Shared configuration contract. Installation/provisioning never enables calls.
begin;

create function coach_private.valid_route(r jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(r)='object'
 and not exists(select 1 from jsonb_object_keys(r) k where k not in ('model','provider','providerSlug','upstream','privacy','structured_outputs','reasoning'))
 and jsonb_typeof(r->'model')='string' and length(r->>'model')<=150
 and r->>'model' ~* '^[a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._:-]*:free$'
 and position('..' in r->>'model')=0
 and jsonb_typeof(r->'providerSlug')='string' and length(r->>'providerSlug')<=85
 and r->>'providerSlug' ~* '^[a-z0-9][a-z0-9._/-]*$' and position('..' in r->>'providerSlug')=0
 and r->>'provider'='openrouter/'||(r->>'providerSlug')
 and jsonb_typeof(r->'upstream')='string' and length(btrim(r->>'upstream')) between 1 and 100
 and jsonb_typeof(r->'privacy')='object'
 and not exists(select 1 from jsonb_object_keys(r->'privacy') k where k not in ('category','policy_url','terms_url'))
 and r->'privacy'->>'category' in ('zdr','safety_retention','retention_unknown')
 and r->'privacy' ?& array['policy_url','terms_url']
 and not exists(select 1 from jsonb_each(r->'privacy') x where x.key in ('policy_url','terms_url')
   and x.value<>'null'::jsonb and (jsonb_typeof(x.value)<>'string' or length(x.value#>>'{}')>2000
     or (x.value#>>'{}') !~ '^https://[^/@[:space:]]+([/?#]|$)')),false)
$$;
create function coach_private.privacy_token(r jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_array(r->>'model',r->>'providerSlug',r->'privacy'->>'category',r->'privacy'->'policy_url',r->'privacy'->'terms_url')
$$;

create table coach_private.configuration (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 contract_version integer not null default 3 check(contract_version=3),
 target_id uuid not null, environment text not null check(environment in ('local','hosted','disposable')),
 target_origin text not null, installation_marker text not null,
 runtime_profile text not null check(runtime_profile in ('free_v1','mock_v1')),
 route jsonb check(route is null or coach_private.valid_route(route)),
 privacy_ack jsonb, privacy_acknowledged_at timestamptz,
 daily_request_limit integer not null default 20 check(daily_request_limit between 0 and 1000),
 revision text not null default gen_random_uuid()::text check(revision='initial' or revision ~ '^[0-9a-f-]{36}$'),
 updated_at timestamptz,
 live_approved boolean not null default false, live_approved_at timestamptz, approval_reference text check(length(approval_reference) between 1 and 200),
 emergency_disabled boolean not null default false, control_changed_at timestamptz,
 control_reference text check(length(control_reference) between 1 and 200),
 mock_enabled boolean not null default false, mock_policy jsonb,
 check((route is null and privacy_ack is null and privacy_acknowledged_at is null)
   or (route is not null and privacy_ack is not null and privacy_ack=coach_private.privacy_token(route))),
 check(not live_approved or (runtime_profile='free_v1' and live_approved_at is not null and approval_reference is not null)),
 check(environment='disposable' or (runtime_profile='free_v1' and not mock_enabled and mock_policy is null)),
 check(mock_policy is null or jsonb_typeof(mock_policy)='object'),
 check((environment='local' and target_origin='http://127.0.0.1:54321' and installation_marker ~ '^orfree_[0-9a-f]{32}$')
   or (environment='hosted' and target_origin ~ '^https://[a-z0-9]+[.]supabase[.]co$' and installation_marker ~ '^hosted_[0-9a-f]{32}$')
   or (environment='disposable' and target_origin ~ '^http://(127[.]0[.]0[.]1|localhost):[0-9]+$'
     and target_origin !~ ':54321$' and installation_marker ~ '^coach_m4_[0-9a-f]{32}$'))
);
create unique index configuration_one_real_owner on coach_private.configuration((true)) where environment<>'disposable';
alter table coach_private.configuration enable row level security;
revoke all on coach_private.configuration from public,anon,authenticated,service_role;

create function coach_private.guard_configuration() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and row(new.owner_id,new.target_id,new.environment,new.target_origin,new.installation_marker,new.runtime_profile)
   is distinct from row(old.owner_id,old.target_id,old.environment,old.target_origin,old.installation_marker,old.runtime_profile) then
   raise exception 'Configuration identity immutable' using errcode='23514'; end if;
 if exists(select 1 from coach_private.configuration c where c.owner_id<>new.owner_id and
   (c.environment<>'disposable' or new.environment<>'disposable' or
    row(c.target_id,c.target_origin,c.installation_marker) is distinct from row(new.target_id,new.target_origin,new.installation_marker))) then
   raise exception 'Installation binding mismatch' using errcode='23514'; end if;
 return new;
end $$;
create trigger configuration_identity before insert or update on coach_private.configuration for each row execute function coach_private.guard_configuration();

create function coach_private.provision_configuration(p_owner uuid,p_target_id uuid,p_environment text,p_origin text,p_marker text,p_profile text)
returns jsonb language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(730327003);
 insert into coach_private.configuration(owner_id,target_id,environment,target_origin,installation_marker,runtime_profile)
 values(p_owner,p_target_id,p_environment,p_origin,p_marker,p_profile);
 return jsonb_build_object('provisioned',true,'live_approved',false,'mock_enabled',false);
end $$;

-- Historical local values are supplied by an authorized operator from a privately
-- verified pre-migration snapshot. No DDL/body from that snapshot is executed.
create function coach_private.import_local_v2(p_owner uuid,p_target_id uuid,p_origin text,p_snapshot jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare legacy jsonb; saved jsonb;
begin
 select substring(v from 24)::jsonb into legacy from pg_catalog.pg_db_role_setting s
 cross join lateral unnest(s.setconfig) v where s.setdatabase=(select oid from pg_catalog.pg_database where datname=current_database())
 and s.setrole=0 and split_part(v,'=',1)='vocabulary.coach_route';
 saved:=p_snapshot->'configuration';
 if p_origin<>'http://127.0.0.1:54321' or saved is null or legacy is distinct from saved
   or p_snapshot->>'policy_version' is distinct from '2' or p_snapshot->>'owner_id' is distinct from p_owner::text
   or jsonb_typeof(p_snapshot->'emergency_disabled') is distinct from 'boolean'
   or coalesce(p_snapshot->>'verified_policy_hash','') !~ '^[0-9a-fA-F]{64}$' then raise exception 'Verified local v2 snapshot required' using errcode='23514'; end if;
 perform coach_private.provision_configuration(p_owner,p_target_id,'local',p_origin,p_snapshot->>'installation_marker','free_v1');
 update coach_private.configuration set route=saved->'route',privacy_ack=coach_private.privacy_token(saved->'route'),
   privacy_acknowledged_at=(p_snapshot->>'privacy_acknowledged_at')::timestamptz, daily_request_limit=(saved->>'daily_request_limit')::integer,
   revision=saved->>'revision',updated_at=(saved->>'updated_at')::timestamptz,
   emergency_disabled=(p_snapshot->>'emergency_disabled')::boolean where owner_id=p_owner;
 return jsonb_build_object('imported',true,'live_approved',false,'revision',saved->>'revision');
end $$;

-- Every mutating/dispatch transaction obtains the same lock and physically
-- writes this row, including when there are no workflows to fence yet.
create function coach_private.fence(p_owner uuid,p_target_id uuid) returns coach_private.configuration language plpgsql volatile set search_path='' as $$
declare c coach_private.configuration;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,3));
 update coach_private.configuration set revision=revision where owner_id=p_owner and target_id=p_target_id returning * into c;
 if not found then raise exception 'Configured owner/target required' using errcode='42501'; end if;
 update public.coach_workflows set revision=revision where user_id=p_owner;
 return c;
end $$;

create function coach_private.set_live_approval(p_owner uuid,p_target_id uuid,p_expected_revision text,p_approved boolean,p_reference text)
returns jsonb language plpgsql set search_path='' as $$
declare c coach_private.configuration;
begin
 c:=coach_private.fence(p_owner,p_target_id);
 if c.revision is distinct from p_expected_revision then raise exception 'CONFIG_STALE'; end if;
 if p_approved is null or p_reference is null or length(p_reference) not between 1 and 200 or c.runtime_profile<>'free_v1' then raise exception 'Explicit free-policy approval required'; end if;
 if p_approved and exists(select 1 from public.coach_calls where user_id=p_owner and status='running' and expires_at>clock_timestamp()) then raise exception 'CONFIG_BUSY'; end if;
 update coach_private.configuration set live_approved=p_approved,live_approved_at=case when p_approved then clock_timestamp() else live_approved_at end,
 approval_reference=p_reference,revision=gen_random_uuid()::text,control_changed_at=clock_timestamp(),control_reference=p_reference where owner_id=p_owner;
 return jsonb_build_object('live_approved',p_approved);
end $$;
create function coach_private.clear_emergency_disable(p_owner uuid,p_target_id uuid,p_expected_revision text,p_reference text)
returns jsonb language plpgsql set search_path='' as $$
declare c coach_private.configuration;
begin
 c:=coach_private.fence(p_owner,p_target_id);
 if c.revision is distinct from p_expected_revision then raise exception 'CONFIG_STALE'; end if;
 if p_reference is null or length(p_reference) not between 1 and 200 then raise exception 'Explicit clearance required'; end if;
 if exists(select 1 from public.coach_calls where user_id=p_owner and status='running' and expires_at>clock_timestamp()) then raise exception 'CONFIG_BUSY'; end if;
 update coach_private.configuration set emergency_disabled=false,revision=gen_random_uuid()::text,control_changed_at=clock_timestamp(),control_reference=p_reference where owner_id=p_owner;
 return jsonb_build_object('emergency_disabled',false);
end $$;

-- Retired authority: no fallback to pg_db_role_setting or legacy policy bodies.
create or replace function coach_private.policy() returns jsonb language sql stable set search_path='' as $$ select '{}'::jsonb $$;
create function coach_private.policy(p_owner uuid) returns jsonb language plpgsql volatile set search_path='' as $$
declare c coach_private.configuration; other_calls integer; spent numeric;
begin
 select * into c from coach_private.configuration where owner_id=p_owner;
 if not found then return '{}'::jsonb; end if;
 if c.runtime_profile='mock_v1' then
   return coalesce(c.mock_policy,'{}') || jsonb_build_object('mode','mock','enabled',c.mock_enabled and not c.emergency_disabled,'fixture_id',c.installation_marker,'owner_id',p_owner);
 end if;
 select count(*) filter(where not(provider like 'openrouter/%' or provider='openrouter')),coalesce(sum(reserved_cost),0)
 into other_calls,spent from public.coach_calls where user_id=p_owner and budget_date=(statement_timestamp() at time zone 'UTC')::date;
 return jsonb_build_object('mode','live','approved',c.live_approved,'enabled',c.live_approved and not c.emergency_disabled and c.route is not null,
   'owner_id',p_owner,'fixture_id',c.installation_marker,'model',c.route->>'model','provider',c.route->>'provider',
   'providerSlug',c.route->>'providerSlug','upstream',c.route->>'upstream','max_calls',c.daily_request_limit+other_calls,
   'daily_spend',spent,'reserve_cost',0,'max_stage_attempts',10,'timeout_ms',30000,'lease_ms',60000,'max_output_tokens',4096,
   'engine_version','coach.engine.v1','prompt_versions',jsonb_build_object('evaluate','coach.evaluate.v1','correct','coach.correct.v1'),
   'rubric_version','production.rubric.v1','schema_version','coach.schema.v1');
end $$;

create function public.coach_configuration_read(p_owner uuid,p_target_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c coach_private.configuration; u jsonb; used integer; day date:=(statement_timestamp() at time zone 'UTC')::date;
begin
 select * into c from coach_private.configuration where owner_id=p_owner and target_id=p_target_id;
 if not found then raise exception 'Configured owner/target required' using errcode='42501'; end if;
 select count(*) filter(where budget_date=day)::integer,jsonb_build_object('utc_day',day,'used',count(*) filter(where budget_date=day),
 'lifetime',count(*),'successful',count(*) filter(where status='accepted'),
 'failed',count(*) filter(where status in ('failed','expired','stale') or status='running' and expires_at<=statement_timestamp()),
 'running',count(*) filter(where status='running' and expires_at>statement_timestamp()),
 'today_successful',count(*) filter(where budget_date=day and status='accepted'),
 'today_failed',count(*) filter(where budget_date=day and (status in ('failed','expired','stale') or status='running' and expires_at<=statement_timestamp())),
 'reset_at',to_char((day+1)::timestamp,'YYYY-MM-DD"T"HH24:MI:SS"Z"')) into used,u
 from public.coach_calls where user_id=p_owner and (provider like 'openrouter/%' or provider='openrouter');
 return jsonb_build_object('contract_version',3,'target_id',c.target_id,'environment',c.environment,'target_origin',c.target_origin,
 'installation_marker',c.installation_marker,'runtime_profile',c.runtime_profile,'live_approved',c.live_approved,'emergency_disabled',c.emergency_disabled,'mock_enabled',c.mock_enabled,
 'configuration',jsonb_build_object('revision',c.revision,'route',c.route,'updated_at',c.updated_at,'daily_request_limit',c.daily_request_limit),
 'usage',u||jsonb_build_object('limit',c.daily_request_limit,'remaining',greatest(0,c.daily_request_limit-used)),
 'active',(select count(*) from public.coach_calls where user_id=p_owner and status='running' and expires_at>statement_timestamp()),
 'pending',(select count(*) from public.coach_workflows where user_id=p_owner and purpose='day0' and evaluation_call_id is not null and correction_call_id is null));
end $$;

create function coach_private.save_guard(p_owner uuid,p_target_id uuid,p_expected_revision text) returns coach_private.configuration language plpgsql set search_path='' as $$
declare c coach_private.configuration;
begin
 c:=coach_private.fence(p_owner,p_target_id);
 if c.emergency_disabled then raise exception 'CONFIG_DISABLED'; end if;
 if c.revision is distinct from p_expected_revision then raise exception 'CONFIG_STALE'; end if;
 if exists(select 1 from public.coach_calls where user_id=p_owner and status='running' and expires_at>clock_timestamp()) then raise exception 'CONFIG_BUSY'; end if;
 return c;
end $$;
create function public.coach_configuration_save_route(p_owner uuid,p_target_id uuid,p_expected_revision text,p_route jsonb,p_privacy_ack jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform coach_private.save_guard(p_owner,p_target_id,p_expected_revision);
 if not coach_private.valid_route(p_route) or p_privacy_ack is distinct from coach_private.privacy_token(p_route) then raise exception 'Valid free route and privacy acknowledgment required' using errcode='23514'; end if;
 if exists(select 1 from public.coach_workflows w join public.coach_calls e on e.id=w.evaluation_call_id where w.user_id=p_owner and w.purpose='day0'
 and w.correction_call_id is null and (e.model<>p_route->>'model' or e.provider<>p_route->>'provider')) then raise exception 'CONFIG_BUSY'; end if;
 update coach_private.configuration set route=p_route,privacy_ack=p_privacy_ack,privacy_acknowledged_at=case when privacy_ack is distinct from p_privacy_ack then clock_timestamp() else privacy_acknowledged_at end,
 revision=gen_random_uuid()::text,updated_at=clock_timestamp() where owner_id=p_owner;
 return public.coach_configuration_read(p_owner,p_target_id);
end $$;
create function public.coach_configuration_save_limit(p_owner uuid,p_target_id uuid,p_expected_revision text,p_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform coach_private.save_guard(p_owner,p_target_id,p_expected_revision);
 if p_limit is null or p_limit not between 0 and 1000 then raise exception 'Invalid daily limit' using errcode='23514'; end if;
 update coach_private.configuration set daily_request_limit=p_limit,revision=gen_random_uuid()::text,updated_at=clock_timestamp() where owner_id=p_owner;
 return public.coach_configuration_read(p_owner,p_target_id);
end $$;
create function public.coach_emergency_disable(p_owner uuid,p_target_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare c coach_private.configuration;
begin
 c:=coach_private.fence(p_owner,p_target_id);
 if not c.emergency_disabled then update coach_private.configuration set emergency_disabled=true,revision=gen_random_uuid()::text,
 control_changed_at=clock_timestamp(),control_reference='application emergency disable' where owner_id=p_owner; end if;
 return jsonb_build_object('emergency_disabled',true);
end $$;

-- Exactly one durable dispatch opportunity per claim; no duplicate ledger.
alter table public.coach_calls add column dispatched_at timestamptz;
alter table public.coach_calls add constraint dispatch_within_lease check(dispatched_at is null or (dispatched_at>=started_at and dispatched_at<expires_at));
create function public.coach_dispatch_check(p_owner uuid,p_target_id uuid,p_call uuid,p_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare cfg coach_private.configuration; c public.coach_calls;
begin
 cfg:=coach_private.fence(p_owner,p_target_id);
 perform 1 from public.coach_workflows w join public.coach_calls a on a.workflow_id=w.id where a.id=p_call and a.user_id=p_owner for update of w;
 select * into c from public.coach_calls where id=p_call and user_id=p_owner for update;
 if not found or p_token is null or c.lease_token<>p_token or c.status<>'running' or c.expires_at<=clock_timestamp() or c.dispatched_at is not null then
   return jsonb_build_object('allowed',false,'reason','invalid_or_consumed_claim'); end if;
 if cfg.emergency_disabled or (c.mode='live' and (not cfg.live_approved or cfg.runtime_profile<>'free_v1' or cfg.route is null
   or c.provider is distinct from cfg.route->>'provider' or c.model is distinct from cfg.route->>'model'
   or c.engine_version is distinct from 'coach.engine.v1' or c.prompt_version<>case when c.stage='evaluate' then 'coach.evaluate.v1' else 'coach.correct.v1' end
   or c.rubric_version<>'production.rubric.v1' or c.schema_version<>'coach.schema.v1' or c.timeout_ms<>30000 or c.max_output_tokens<>4096))
   or (c.mode='mock' and (cfg.environment<>'disposable' or not cfg.mock_enabled)) then return jsonb_build_object('allowed',false,'reason','configuration_missing'); end if;
 update public.coach_calls set dispatched_at=clock_timestamp() where id=c.id;
 return jsonb_build_object('allowed',true,'route',cfg.route,'configuration_revision',cfg.revision);
end $$;

create or replace function coach_private.guard_call() returns trigger language plpgsql set search_path='' as $$
declare w public.coach_workflows; item text;
begin
  select * into strict w from public.coach_workflows where id=new.workflow_id and user_id=new.user_id;
  if new.stage='correct' and (w.purpose<>'day0' or w.evaluation_call_id is null or w.choice_kind is null) then raise exception 'Correction gate missing' using errcode='23514'; end if;
  if tg_op='INSERT' then
    if new.dispatched_at is not null then raise exception 'Call starts undispatched' using errcode='23514'; end if;
    if new.status<>'running' then raise exception 'Call starts running' using errcode='23514'; end if;
  else
    if old.dispatched_at is null and new.dispatched_at is not null and old.status='running' and new.status='running'
      and (to_jsonb(new)-'dispatched_at')=(to_jsonb(old)-'dispatched_at') then
      if clock_timestamp()>=old.expires_at then raise exception 'Expired claim' using errcode='55000'; end if;
      new.dispatched_at:=clock_timestamp(); return new;
    end if;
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

create or replace function public.coach_claim(p_user uuid,p_workflow uuid,p_stage text,p_key uuid,p_timezone text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.coach_workflows; c public.coach_calls; cfg jsonb; binding coach_private.configuration; today date:=public.learner_today(p_timezone);
  calls integer; spent numeric; attempts integer; accepted uuid; now_at timestamptz:=clock_timestamp();
begin

  -- A fixed UTC billing day prevents caller timezone changes resetting quotas.
  today:=public.learner_today('UTC');
  if p_user is null or p_key is null or p_stage is null or p_stage not in ('evaluate','correct') then raise exception 'Invalid claim' using errcode='23514'; end if;
  -- Physical owner-wide writes fence stale repeatable-read snapshots across
  -- workflows. The trigger preserves logical revisions on these no-op writes;
  -- do not skip the writes or narrow them to the requested workflow only.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,3));
  if not exists(select 1 from public.coach_workflows where id=p_workflow and user_id=p_user) then
    raise exception 'Owned workflow required' using errcode='42501'; end if;
  select * into binding from coach_private.configuration where owner_id=p_user;
  if not found then return jsonb_build_object('status','configuration_missing'); end if;
  binding:=coach_private.fence(p_user,binding.target_id);
  cfg:=coach_private.policy(p_user);
  if cfg ? 'prompt_versions' then cfg:=cfg || jsonb_build_object('prompt_version',cfg->'prompt_versions'->>p_stage); end if;
  now_at:=clock_timestamp();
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


create or replace function public.coach_day0_state(p_word uuid) returns jsonb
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
    'fixture_id',(select installation_marker from coach_private.configuration where owner_id=v.user_id),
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

alter table coach_private.configuration owner to postgres;
do $$ declare f record; begin
 for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='coach_private' loop
   execute format('alter function %s owner to postgres',f.signature);
   execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
 end loop;
 for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname in ('coach_configuration_read','coach_configuration_save_route','coach_configuration_save_limit','coach_emergency_disable','coach_dispatch_check') loop
   execute format('alter function %s owner to postgres',f.signature);
   execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
   execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;
commit;
