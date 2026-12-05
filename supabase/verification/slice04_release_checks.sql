-- Read-only. Run only in the explicitly verified release target, after the
-- separately authorized migration. Never enable/start a pilot here.
begin read only;
select version from supabase_migrations.schema_migrations order by version;
select relname,relrowsecurity from pg_class where oid in ('public.learning_pilots'::regclass,'public.words'::regclass,'public.study_sessions'::regclass);
select schemaname,tablename,policyname,roles,cmd from pg_policies where tablename='learning_pilots';
select count(*) filter(where pilot_activation_enabled) as enabled_pilot_controls from coach_private.configuration;
select count(*) as persisted_pilots from public.learning_pilots;
select count(*) as disabled_public_triggers from pg_trigger t join pg_class c on c.oid=t.tgrelid
  join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal and t.tgenabled='D';
select has_table_privilege('anon','public.learning_pilots','SELECT') as anon_read,
  has_table_privilege('authenticated','public.learning_pilots','INSERT,UPDATE,DELETE') as learner_direct_write,
  has_function_privilege('anon','public.start_learning_pilot(text)','EXECUTE') as anon_start,
  has_function_privilege('service_role','public.start_learning_pilot(text)','EXECUTE') as service_start;
-- Expected: RLS on; owner SELECT only; zero enabled controls/pilots before
-- genuine activation; zero disabled public triggers; all privilege flags false.
rollback;
