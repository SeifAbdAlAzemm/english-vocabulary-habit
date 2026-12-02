-- Catalog/table SELECT only. Use an approved read-only operator with visibility
-- of private configuration, never broaden application grants to run this file.
-- Run after compatibility migration; an absent object is a hard failure.
with new_rpc as (
 select p.* from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('coach_configuration_read','coach_configuration_save_route','coach_configuration_save_limit','coach_emergency_disable','coach_dispatch_check')
), private_fn as (
 select p.* from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='coach_private'
)
select jsonb_build_object(
 'migration_versions',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
 'rpc_count',(select count(*) from new_rpc),
 'rpc_privilege_violations',(select count(*) from new_rpc where has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute') or not has_function_privilege('service_role',oid,'execute')),
 'private_execute_violations',(select count(*) from private_fn where has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute') or has_function_privilege('service_role',oid,'execute')),
 'private_function_owner_or_path_violations',(select count(*) from private_fn where proowner<>'postgres'::regrole or not coalesce(proconfig,'{}') @> array['search_path=""']),
 'function_owner_or_path_violations',(select count(*) from new_rpc where proowner<>'postgres'::regrole or not prosecdef or not coalesce(proconfig,'{}') @> array['search_path=""']),
 'tables_missing_rls',(select count(*) from pg_catalog.pg_class where oid in ('public.words'::regclass,'public.study_sessions'::regclass,'public.review_obligations'::regclass,'public.review_attempts'::regclass,'public.review_productions'::regclass,'public.review_reveals'::regclass,'public.review_feedback'::regclass,'public.coach_workflows'::regclass,'public.coach_calls'::regclass,'public.day0_recalls'::regclass,'public.production_checks'::regclass,'coach_private.configuration'::regclass) and not relrowsecurity),
 'private_table_privilege_violations',(select count(*) from (values('anon'),('authenticated'),('service_role')) r(role) where has_table_privilege(role,'coach_private.configuration','select,insert,update,delete')),
 'configuration_invalid',(select count(*) from coach_private.configuration where contract_version<>3 or (route is not null and privacy_ack is null) or environment<>'disposable' and (mock_enabled or mock_policy is not null)),
 'configuration_count',(select count(*) from coach_private.configuration),
 'live_approved_count',(select count(*) from coach_private.configuration where live_approved),
 'mock_enabled_count',(select count(*) from coach_private.configuration where mock_enabled),
 'table_owner_violations',(select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','coach_private') and c.relkind='r' and c.relowner<>'postgres'::regrole),
 'privileged_coach_rpc_violations',(select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('coach_open','coach_claim','coach_finish','annotate_production') and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or not has_function_privilege('service_role',p.oid,'execute'))),
 'configuration_digest',(select encode(sha256(convert_to(coalesce(jsonb_agg((to_jsonb(c)-array['privacy_acknowledged_at','updated_at','live_approved_at','control_changed_at'])||jsonb_build_object(
   'privacy_acknowledged_at',to_char(c.privacy_acknowledged_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'updated_at',to_char(c.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'live_approved_at',to_char(c.live_approved_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'control_changed_at',to_char(c.control_changed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) order by owner_id)::text,'[]'),'UTF8')),'hex') from coach_private.configuration c),
 'retired_policy_definition_hash',(select md5(prosrc) from pg_catalog.pg_proc where oid='coach_private.policy()'::regprocedure),
 'retired_policy_is_disabled',(select position('select ''{}''::jsonb' in prosrc)>0 from pg_catalog.pg_proc where oid='coach_private.policy()'::regprocedure),
 'invalid_dispatch_timestamps',(select count(*) from public.coach_calls where dispatched_at<started_at or dispatched_at>=expires_at),
 'correction_policy_present',exists(select 1 from pg_catalog.pg_policies where schemaname='public' and tablename='coach_calls' and policyname='call_owner' and qual like '%correction_revealed_at%'),
 'coach_results_invoker',(select coalesce(reloptions,'{}') @> array['security_invoker=true'] from pg_catalog.pg_class where oid='public.coach_results'::regclass),
 'unvalidated_constraints',(select count(*) from pg_catalog.pg_constraint where connamespace in ('public'::regnamespace,'coach_private'::regnamespace) and not convalidated),
 'constraint_manifest',(select jsonb_agg(jsonb_build_array(conrelid::regclass::text,conname,pg_catalog.pg_get_constraintdef(oid)) order by conrelid::regclass::text,conname) from pg_catalog.pg_constraint where connamespace in ('public'::regnamespace,'coach_private'::regnamespace)),
 'index_manifest',(select jsonb_agg(jsonb_build_array(schemaname,tablename,indexname,indexdef) order by schemaname,tablename,indexname) from pg_catalog.pg_indexes where schemaname in ('public','coach_private'))
) as verification;
