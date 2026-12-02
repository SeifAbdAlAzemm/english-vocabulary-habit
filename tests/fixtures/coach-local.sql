-- Synthetic fixture in a generated DB, under actual local Supabase roles.
create function pg_temp.expect_error(p_sql text,p_code text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlstate=p_code then return; end if;
    raise exception 'Expected %, got %: %',p_code,sqlstate,sqlerrm;
  end;
  raise exception 'Expected rejection: %',p_sql;
end $$;
grant execute on function pg_temp.expect_error(text,text) to anon,authenticated,service_role;
insert into auth.users values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
set role authenticated;
select start_study_session(learner_today('UTC'),true) as sid \gset
select save_session_word(:'sid',0,jsonb_build_object('id','11111111-1111-4111-8111-111111111111','target','analysis','learn_date',learner_today('UTC'),
  'meaning','Synthetic definition','part_of_speech','noun','source_example','Synthetic example with analysis.',
  'source_url','https://example.test','first_sentence','My analysis explains the weekly test results.'),'[]');
select pg_temp.expect_error($q$select coach_open('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','day0','11111111-1111-4111-8111-111111111111')$q$,'42501');
select pg_temp.expect_error('select lease_token from coach_calls','42501');
select pg_temp.expect_error('update coach_workflows set revision=revision','42501');
set role anon;
select pg_temp.expect_error('select * from coach_workflows','42501');
reset role;
-- Explicit operator setup only in the generated database.
select coach_private.provision_configuration('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','disposable','http://127.0.0.1:55321','coach_m4_00000000000000000000000000000000','mock_v1');
update coach_private.configuration set mock_enabled=true,mock_policy='{"mode":"mock","provider":"synthetic","model":"fixture","prompt_version":"1","rubric_version":"1","schema_version":"1","max_calls":10,"max_stage_attempts":3,"daily_spend":10,"reserve_cost":1,"lease_ms":60000,"timeout_ms":1000,"max_output_tokens":200}';
set role service_role;
select coach_open('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','day0','11111111-1111-4111-8111-111111111111') as wf \gset
select pg_temp.expect_error('insert into coach_workflows(user_id,purpose) values(null,null)','42501');
select pg_temp.expect_error(format('select coach_claim(%L,%L,%L,gen_random_uuid(),%L)','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',:'wf','evaluate','UTC'),'42501');
select coach_claim('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',:'wf','evaluate',gen_random_uuid(),'UTC') as call \gset
select coach_finish('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',(:'call'::jsonb->>'call_id')::uuid,(:'call'::jsonb->>'lease_token')::uuid,
  '{"score":2,"reason":"Synthetic local-role assertion","hints":[],"issues":[]}');
set role authenticated;
select coach_choose(:'wf',gen_random_uuid(),'no_correction_needed',null,'UTC');
select pg_temp.expect_error(format('select coach_claim(%L,%L,%L,gen_random_uuid(),%L)','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',:'wf','correct','UTC'),'42501');
select pg_temp.expect_error(format('update coach_calls set score=0 where workflow_id=%L',:'wf'),'42501');
set role service_role;
select coach_claim('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',:'wf','correct',gen_random_uuid(),'UTC') as correction_call \gset
select coach_finish('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',(:'correction_call'::jsonb->>'call_id')::uuid,(:'correction_call'::jsonb->>'lease_token')::uuid,
  '{"corrected_version":"My analysis explains the weekly test results.","explanation":"Synthetic hidden local explanation"}');
set role authenticated;
do $$ begin
  if exists(select 1 from coach_calls where stage='correct') or exists(select 1 from coach_results where stage='correct')
    or coach_day0_state('11111111-1111-4111-8111-111111111111')->'correction'<>'null'::jsonb then raise exception 'Premature correction read'; end if;
end $$;
select coach_reveal(:'wf','UTC');
do $$ begin
  if coach_day0_state('11111111-1111-4111-8111-111111111111')->'correction'->>'explanation'<>'Synthetic hidden local explanation' then raise exception 'Revealed correction missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ begin
  if exists(select 1 from coach_workflows) or exists(select 1 from coach_results) then raise exception 'Cross-owner read'; end if;
end $$;
reset role;
do $$ declare f record; begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('coach_open','coach_claim','coach_finish','annotate_production') loop
    if has_function_privilege('authenticated',f.oid,'execute') or has_function_privilege('anon',f.oid,'execute') then raise exception 'Forging capability exposed'; end if;
  end loop;
end $$;
update coach_private.configuration set mock_enabled=false;

set role service_role;
select pg_temp.expect_error('select * from coach_private.configuration','42501');
select pg_temp.expect_error($q$select coach_private.provision_configuration(null,null,'hosted','https://synthetic.supabase.co','hosted_00000000000000000000000000000000','free_v1')$q$,'42501');
reset role;
set role anon;
select pg_temp.expect_error($q$select coach_configuration_read('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111')$q$,'42501');
set role authenticated;
select pg_temp.expect_error($q$select coach_configuration_save_limit('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','initial',1000)$q$,'42501');
select pg_temp.expect_error($q$select coach_emergency_disable('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111')$q$,'42501');
reset role;
