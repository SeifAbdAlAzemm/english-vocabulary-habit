import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// Called only by the existing generated-stack wrapper. Historical timestamps
// are synthetic fixtures; no production clock override or learner RPC is added.
export async function progressFixtures(stack, startOwner) {
  assert.match(stack.projectId, /^coach-m4-[a-f0-9]{24}$/);
  assert.ok(new URL(stack.url).hostname === "127.0.0.1" || new URL(stack.url).hostname === "localhost");
  const admin = createClient(stack.url, stack.adminKey, { auth: { persistSession: false } });
  const credentials = { email: `progress-ended-${randomUUID()}@example.test`, password: `Aa9!${randomUUID()}` };
  const created = await admin.auth.admin.createUser({ ...credentials, email_confirm: true }); assert.ifError(created.error);
  const effective = { email: `progress-effective-${randomUUID()}@example.test`, password: `Aa9!${randomUUID()}` };
  const effectiveUser = await admin.auth.admin.createUser({ ...effective, email_confirm: true }); assert.ifError(effectiveUser.error);
  const owner = created.data.user.id;
  const word = randomUUID(), day7 = randomUUID(), workflow = randomUUID(), call = randomUUID();
  await stack.sql(`
    begin;
    update coach_private.configuration set pilot_activation_enabled=true where owner_id='${startOwner}';
    insert into learning_pilots(user_id,started_at,start_date,reporting_timezone,end_date,cutoff_at)
      values('${owner}',(current_date-14)::timestamptz,current_date-14,'UTC',current_date-1,current_date::timestamptz);
    select set_config('request.jwt.claim.sub','${owner}',false);
    -- Seed historical obligation timestamps explicitly. Only the automatic
    -- schedule generator is suspended; ownership/integrity guards stay on.
    alter table words disable trigger schedule_word_reviews;
    do $fixture$ declare sid uuid; version integer; attempt uuid; d date:=current_date-14; n integer;
    begin
      sid:=start_study_session(d,true);
      update study_sessions set chosen_words=1 where id=sid;
      select s.version into version from study_sessions s where id=sid;
      insert into words(id,user_id,session_id,target,learn_date,meaning,part_of_speech,source_example,source_url,first_sentence,created_at)
        values('${word}','${owner}',sid,'synthetic-progress-word',d,'Synthetic meaning','noun','A source example for the fixture.','https://example.test','My original synthetic sentence preserves the evidence.',d::timestamptz);
      insert into review_obligations(user_id,word_id,kind,checkpoint,due_date,created_at)
        select '${owner}','${word}','milestone',checkpoint,d+checkpoint,d::timestamptz from unnest(array[1,3,7,14,30]) checkpoint;
      select s.version into version from study_sessions s where id=sid;
      perform close_study_session(sid,version,'{}','[]',1,true);
      for n in 0..11 loop
        attempt:=gen_random_uuid();
        insert into review_attempts(id,user_id,session_id,word_id,scheduled_date,recall,attempted_at,actual_date,timezone,requires_sentence)
          values(attempt,'${owner}',sid,'${word}',null,'remembered',(d+n)::timestamptz,d+n,'UTC',false);
        insert into review_reveals(attempt_id,user_id,revealed_at) values(attempt,'${owner}',(d+n)::timestamptz);
        insert into review_feedback(attempt_id,user_id,session_id,acknowledged_at,actual_date) values(attempt,'${owner}',sid,(d+n)::timestamptz,d+n);
      end loop;
      foreach n in array array[1,3,7] loop
        attempt:=case when n=7 then '${day7}'::uuid else gen_random_uuid() end;
        insert into review_attempts(id,user_id,session_id,word_id,scheduled_date,recall,attempted_at,actual_date,timezone,requires_sentence)
          values(attempt,'${owner}',sid,'${word}',d+n,'remembered',(d+n)::timestamptz,d+n,'UTC',n=7);
        if n=7 then
          insert into review_productions(attempt_id,user_id,first_sentence,created_at) values(attempt,'${owner}','We use a different synthetic sentence for delayed production.',(d+n)::timestamptz);
        end if;
        insert into review_reveals(attempt_id,user_id,revealed_at) values(attempt,'${owner}',(d+n)::timestamptz);
        insert into review_feedback(attempt_id,user_id,session_id,acknowledged_at,actual_date) values(attempt,'${owner}',sid,(d+n)::timestamptz,d+n);
      end loop;
    end $fixture$;
    alter table words enable trigger schedule_word_reviews;
    insert into coach_workflows(id,user_id,purpose,day7_attempt_id,created_at) values('${workflow}','${owner}','day7','${day7}',(current_date-7)::timestamptz);
    insert into coach_calls(id,workflow_id,user_id,stage,request_key,attempt_number,started_at,expires_at,budget_date,budget_timezone,mode,provider,model,prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost)
      values('${call}','${workflow}','${owner}','evaluate',gen_random_uuid(),1,(current_date-7)::timestamptz,clock_timestamp()+interval '5 minutes',current_date-7,'UTC','live','synthetic-local','fixture-not-a-provider','p-fixture','r-fixture','s-fixture',1000,100,0);
    -- A below-guideline score proves advisory recommendations cannot veto
    -- the authenticated owner's explicit adoption after affirmative judgments.
    update coach_calls set status='accepted',finished_at=(current_date-7)::timestamptz,score=0,reason='Synthetic software fixture, no model called.',hints='{}',issues='{}' where id='${call}';
    update coach_workflows set evaluation_call_id='${call}' where id='${workflow}';
    insert into learning_pilots(user_id,started_at,start_date,reporting_timezone,end_date,cutoff_at,decision,decided_at,decision_date,decision_timezone,effective_date,previous_words,next_words,time_manageable,evidence_sufficient)
      values('${effectiveUser.data.user.id}',(current_date-18)::timestamptz,current_date-18,'UTC',current_date-5,(current_date-4)::timestamptz,
        'adopt',(current_date-3)::timestamptz,current_date-3,'UTC',current_date-2,2,3,true,true);
    commit;
  `);
  const lint = await stack.lint();
  const lintResult = JSON.parse(lint.stdout);
  assert.deepEqual(lintResult.results, [], "Strict schema lint must have no findings");
  assert.equal(lintResult.target.kind, "local");
  assert.equal(lintResult.target.host, "127.0.0.1");
  assert.notEqual(lintResult.target.port, 54322);
  console.log("Slice 04 disposable strict public/private schema lint: zero findings.");
  return { ...credentials, effective };
}
