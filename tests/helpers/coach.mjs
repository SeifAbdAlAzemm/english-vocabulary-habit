import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { identity, learnerA, learnerB, word, save, session, close } from "./database.mjs";
import { normalizeProductionV1, productionSimilarityV1 } from "../../src/lib/production-comparison.ts";

export const mockPolicy = { enabled: true, mode: "mock", provider: "synthetic", model: "test-only",
  prompt_version: "fixture-1", rubric_version: "fixture-1", schema_version: "fixture-1",
  max_calls: 100, max_stage_attempts: 10, daily_spend: 100, reserve_cost: 1,
  lease_ms: 60000, timeout_ms: 1000, max_output_tokens: 200 };
export async function policy(db, patch = {}) {
  await db.query("reset role");
  // Only test constants are embedded. Never read provider keys or remote config.
  const json = JSON.stringify({ ...mockPolicy, ...patch }).replaceAll("'", "''");
  if ((await db.query("select to_regclass('coach_private.configuration') is not null ready")).rows[0].ready) {
    const marker=patch.fixture_id ?? 'coach_m4_00000000000000000000000000000000';
    await db.query(`insert into coach_private.configuration(owner_id,target_id,environment,target_origin,installation_marker,runtime_profile,mock_enabled,mock_policy)
      select id,'11111111-1111-4111-8111-111111111111','disposable','http://127.0.0.1:55321',$1,'mock_v1',$2,$3::jsonb from auth.users
      on conflict(owner_id) do update set mock_enabled=excluded.mock_enabled,mock_policy=excluded.mock_policy`,[marker,patch.enabled!==false && !(patch.mode==="live" && !patch.approved),JSON.stringify({...mockPolicy,...patch})]);
  } else {
  await db.query(`create or replace function coach_private.policy() returns jsonb language sql stable set search_path='' as $$ select '${json}'::jsonb $$`);
  }
}
export const row = async (db, sql, args = []) => (await db.query(sql, args)).rows[0];
export async function fixture(db, count = 1, days = 0) {
  await db.query("reset role");
  await db.query("truncate auth.users cascade");
  await db.query("insert into auth.users values ($1),($2)", [learnerA, learnerB]);
  await policy(db);
  await identity(db, learnerA);
  const date = (await row(db,"select (learner_today('UTC')-$1::integer)::text d",[days])).d;
  const sid = (await row(db,"select start_study_session($1,true) id",[date])).id;
  await db.query("update study_sessions set chosen_words=$1 where id=$2",[count,sid]);
  const words = [];
  for (let i=0;i<count;i++) {
    const w = { ...word(`fixture-${i}`), learn_date:date,
      first_sentence:"I use this analysis to understand my weekly learning progress.",
      source_example:"A careful analysis helps our team understand the project results." };
    await save(db,sid,(await session(db,sid)).version,w); words.push(w);
  }
  return {sid,words};
}
export async function open(db, source, purpose="day0", user=learnerA) {
  await identity(db,"","service_role");
  return (await row(db,"select coach_open($1,$2,$3) id",[user,purpose,source])).id;
}
export async function claim(db, workflow, stage="evaluate", key=randomUUID(), user=learnerA) {
  await identity(db,"","service_role");
  return (await row(db,"select coach_claim($1,$2,$3,$4,'UTC') result",[user,workflow,stage,key])).result;
}
export async function finish(db, call, result, error=null, user=learnerA) {
  await identity(db,"","service_role");
  return db.query("select coach_finish($1,$2,$3,$4::jsonb,$5) id",[user,call.call_id,call.lease_token,result===null?null:JSON.stringify(result),error]);
}
export async function feedbackWord(db,w,score=2,kind="no_correction_needed") {
  const workflow=await open(db,w.id);
  const evaluation=await claim(db,workflow);
  await finish(db,evaluation,{score,reason:"Synthetic contract fixture.",hints:[],issues:[]});
  await identity(db,learnerA);
  await db.query("select coach_choose($1,$2,$3,$4,'UTC')",[workflow,randomUUID(),kind,kind==="second_attempt"?"My revised analysis examines a different useful question.":null]);
  const correction=await claim(db,workflow,"correct");
  await finish(db,correction,{corrected_version:w.first_sentence,explanation:"Synthetic explanation, not educational evaluation."});
  await identity(db,learnerA);
  await db.query("select coach_reveal($1,'UTC')",[workflow]);
  return {workflow,evaluation,correction};
}
export async function recall(db,sid,wid,step="recall",result="remembered",tz="UTC") {
  await identity(db,learnerA);
  return db.query("select day0_practice($1,$2,$3,$4,$5,$6)",[sid,(await session(db,sid)).version,wid,step,result,tz]);
}
export async function completeLearning(db,sid,tz="UTC") {
  await identity(db,learnerA);
  return db.query("select complete_learning_session($1,$2,'[]',$3)",[sid,(await session(db,sid)).version,tz]);
}

// Runs against both PGlite and an actual ephemeral PostgreSQL cluster. The caller
// creates that disposable DB; this suite never accepts a URL or loads .env files.
export async function coachContract(t,db) {
  await t.test("shared normalization vectors and token similarity agree with PostgreSQL",async()=>{
    const vectors=JSON.parse(await readFile(new URL("../fixtures/production-comparison.json",import.meta.url),"utf8"));
    await identity(db,learnerA);
    for(const v of vectors) {
      assert.equal(normalizeProductionV1(v.input),v.normalized);
      assert.equal((await row(db,"select production_normalize_v1($1) value",[v.input])).value,v.normalized);
    }
    await db.query("reset role");
    const a="I use this analysis to understand my weekly learning progress.";
    const b="I use this analysis to understand my monthly learning progress.";
    assert.ok(productionSimilarityV1(a,b)>=0.85);
    assert.ok(Math.abs(Number((await row(db,"select coach_private.similarity($1,$2) n",[a,b])).n)-productionSimilarityV1(a,b))<1e-10);
  });
  await t.test("browser, anon and cross-owner cannot forge results, metadata, claims or ownership",async()=>{
    const f=await fixture(db); const wf=await open(db,f.words[0].id);
    for(const [user,role] of [[learnerA,"authenticated"],[learnerB,"authenticated"],["","anon"]]) {
      await identity(db,user,role);
      await assert.rejects(db.query("select coach_claim($1,$2,'evaluate',$3,'UTC')",[learnerA,wf,randomUUID()]),e=>e.code==="42501");
      await assert.rejects(db.query("select coach_open($1,'day0',$2)",[learnerA,f.words[0].id]),e=>e.code==="42501");
      await assert.rejects(db.query("update coach_workflows set evaluation_call_id=$1 where id=$2",[randomUUID(),wf]),e=>e.code==="42501");
      await assert.rejects(db.query("select lease_token from coach_calls"),e=>e.code==="42501");
      await assert.rejects(db.query("select coach_private.policy()"),e=>e.code==="42501");
    }
    await identity(db,learnerB);
    assert.equal((await db.query("select * from coach_workflows")).rows.length,0);
    await assert.rejects(db.query("select coach_choose($1,$2,'cant_correct',null,'UTC')",[wf,randomUUID()]),e=>e.code==="42501");
    await identity(db,"","service_role");
    await assert.rejects(db.query("update coach_workflows set revision=revision"),e=>e.code==="42501");
    await assert.rejects(db.query("select coach_open($1,'day0',$2)",[learnerB,f.words[0].id]),e=>e.code==="42501");
    await assert.rejects(claim(db,wf,"evaluate",randomUUID(),learnerB),e=>e.code==="42501");
  });
  await t.test("configuration and monetary policy fail closed; UTC quota cannot reset by timezone",async()=>{
    const f=await fixture(db); const wf=await open(db,f.words[0].id);
    await policy(db,{enabled:false}); assert.equal((await claim(db,wf)).status,"configuration_missing");
    await policy(db,{mode:"live",approved:false}); assert.equal((await claim(db,wf)).status,"configuration_missing");
    await policy(db,{daily_spend:0}); assert.equal((await claim(db,wf)).status,"budget_exhausted");
    await policy(db,{daily_spend:1,max_calls:1}); const c=await claim(db,wf); assert.equal(c.status,"claimed");
    await finish(db,c,null,"timeout");
    assert.equal((await row(db,"select coach_claim($1,$2,'evaluate',$3,'Pacific/Kiritimati') r",[learnerA,wf,randomUUID()])).r.status,"budget_exhausted");
    await identity(db,learnerA); assert.equal((await row(db,"select status from coach_results")).status,"failed");
  });
  await t.test("evaluation/choice/correction ordering, score-2 gate and immutable first result",async()=>{
    const f=await fixture(db); const wf=await open(db,f.words[0].id);
    await assert.rejects(claim(db,wf,"correct"),e=>e.code==="23514");
    await identity(db,learnerA);
    await assert.rejects(db.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[wf,randomUUID()]),e=>e.code==="23514");
    const c=await claim(db,wf);
    await assert.rejects(finish(db,c,{score:2,reason:"ok",hints:[],issues:[],corrected_version:"leaked"}),e=>e.code==="23514");
    await assert.rejects(finish(db,c,{score:2,reason:"ok",hints:["a","b","c"],issues:[]}),e=>e.code==="23514");
    const result={score:2,reason:"Original synthetic assessment",hints:[],issues:[]};
    await finish(db,c,result); await finish(db,c,{score:0});
    assert.equal((await claim(db,wf)).call_id,c.call_id);
    await identity(db,learnerA);
    const key=randomUUID(); await db.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[wf,key]);
    await db.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[wf,key]);
    await assert.rejects(db.query("select coach_choose($1,$2,'cant_correct',null,'UTC')",[wf,randomUUID()]),e=>e.code==="23514");
    await assert.rejects(db.query("select coach_reveal($1,'UTC')",[wf]),e=>e.code==="23514");
    const correction=await claim(db,wf,"correct");
    await finish(db,correction,{corrected_version:f.words[0].first_sentence,explanation:"Retain appropriate use."});
    await identity(db,learnerA); await db.query("select coach_reveal($1,'UTC')",[wf]);
    assert.equal((await row(db,"select score from coach_results where id=$1",[c.call_id])).score,2);
    await db.query("reset role");
    await assert.rejects(db.query("update coach_calls set score=0 where id=$1",[c.call_id]),/immutable/);
    await assert.rejects(db.query("update coach_workflows set choice_kind='cant_correct' where id=$1",[wf]),/immutable/);
    await assert.rejects(db.query("update words set first_sentence='replacement' where id=$1",[f.words[0].id]),/immutable/);
  });
  await t.test("classified failures and invalid outputs preserve original evidence and pending stage",async()=>{
    const f=await fixture(db); const wf=await open(db,f.words[0].id);
    for(const error of ["timeout","rate_limited","provider_unavailable","refusal","incomplete","invalid_output","configuration_missing","commit_failed"]) {
      const c=await claim(db,wf);
      await finish(db,c,null,error);
    }
    await identity(db,learnerA);
    assert.equal((await row(db,"select evaluation_call_id from coach_workflows where id=$1",[wf])).evaluation_call_id,null);
    assert.equal((await row(db,"select first_sentence from words where id=$1",[f.words[0].id])).first_sentence,f.words[0].first_sentence);
    const c=await claim(db,wf);
    for(const result of [{score:"2",reason:"Wrong type",hints:[],issues:[]},{score:3,reason:"Out of range",hints:[],issues:[]},
      {score:1,reason:"Wrong hint",hints:[{}],issues:[]},{score:1,reason:"Wrong tag",hints:[],issues:["invented"]}]) {
      await assert.rejects(finish(db,c,result));
    }
    await identity(db,learnerA);
    assert.equal((await row(db,"select status from coach_results where id=$1",[c.call_id])).status,"running");
    await assert.rejects(completeLearning(db,f.sid),e=>e.code==="23514");
  });
  await t.test("scores 0/1 require second attempt or skip; no-correction and identical second sentence fail",async()=>{
    for(const score of [0,1]) {
      const f=await fixture(db); const wf=await open(db,f.words[0].id); const c=await claim(db,wf);
      await finish(db,c,{score,reason:"Synthetic",hints:["Consider usage."],issues:["collocation"]});
      await identity(db,learnerA);
      await assert.rejects(db.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[wf,randomUUID()]),e=>e.code==="23514");
      await assert.rejects(db.query("select coach_choose($1,$2,'second_attempt',$3,'UTC')",[wf,randomUUID(),f.words[0].first_sentence.toUpperCase()]),e=>e.code==="23514");
      await db.query("select coach_choose($1,$2,$3,$4,'UTC')",[wf,randomUUID(),score===0?"cant_correct":"second_attempt",score===0?null:"A new analysis clarifies our next decision."]);
      assert.equal((await claim(db,wf,"correct")).status,"claimed");
    }
  });
  await t.test("selected counts 1/2/3, pending stages, recall gates, optional paragraph and closed history",async()=>{
    for(const count of [1,2,3]) {
      const f=await fixture(db,count);
      await assert.rejects(completeLearning(db,f.sid),e=>e.code==="23514");
      for(const w of f.words) await feedbackWord(db,w);
      for(const w of f.words) {
        await assert.rejects(recall(db,f.sid,w.id,"acknowledge"),e=>e.code==="23514");
        await recall(db,f.sid,w.id,"recall","forgot");
        await assert.rejects(completeLearning(db,f.sid),e=>e.code==="23514");
        await recall(db,f.sid,w.id,"reveal");
        await assert.rejects(completeLearning(db,f.sid),e=>e.code==="23514");
        await recall(db,f.sid,w.id,"acknowledge");
      }
      if(count===2) await db.query("update study_sessions set draft=$1 where id=$2",[{learning:{connected_paragraph:"Optional synthetic paragraph."}},f.sid]);
      assert.equal((await row(db,"select count(*)::int n from review_obligations")).n,5*count);
      assert.equal((await row(db,"select count(*)::int n from review_attempts")).n,0);
      if(count===1) await assert.rejects(db.query("update study_sessions set chosen_words=3,status='completed' where id=$1",[f.sid]),e=>e.code==="23514");
      await completeLearning(db,f.sid,"Africa/Cairo"); const completed=await session(db,f.sid);
      assert.equal(completed.status,"completed"); assert.equal(completed.planned_words,2);
      assert.equal(completed.completion_timezone,"Africa/Cairo");
      await completeLearning(db,f.sid);
      await assert.rejects(db.query("update study_sessions set draft='{}' where id=$1",[f.sid]),e=>e.code==="55000");
      assert.deepEqual(await session(db,f.sid),completed);
    }
  });
  await t.test("delayed practice uses actual dates and separate reveal/check timezones, never retention",async()=>{
    const f=await fixture(db,1,1); const w=f.words[0];
    await feedbackWord(db,w); await recall(db,f.sid,w.id,"recall","remembered","Pacific/Kiritimati");
    await recall(db,f.sid,w.id,"reveal","remembered","America/Los_Angeles");
    await recall(db,f.sid,w.id,"acknowledge","remembered","Africa/Cairo");
    const q=await row(db,"select * from day0_recalls");
    assert.equal(q.timing_class,"delayed_session_practice");
    assert.equal(q.timezone,"Pacific/Kiritimati"); assert.equal(q.reveal_timezone,"America/Los_Angeles");
    assert.equal(q.acknowledgment_timezone,"Africa/Cairo"); assert.ok(new Date(q.acknowledged_at)>=new Date(q.attempted_at));
    assert.equal((await row(db,"select count(*)::int n from review_attempts")).n,0);
    // Later-day procedural completion is allowed; today's +1 remains due and is
    // not satisfied by Q. Completion does not award the original day a full routine.
    await completeLearning(db,f.sid,"Africa/Cairo");
    assert.equal((await row(db,"select count(*)::int n from review_schedule where not completed and due_date<=learner_today('UTC')")).n,1);
    assert.notEqual(String((await session(db,f.sid)).completion_date),String((await session(db,f.sid)).local_date));
    assert.equal((await row(db,"select learn_date::text d from words")).d,w.learn_date);
  });
  await t.test("Day +7 copy rejection retains first recall/remedial and partial recovery; Stage 1 only",async()=>{
    const f=await fixture(db,1,7); const w=f.words[0];
    await close(db,await session(db,f.sid));
    const sid=(await row(db,"select start_practice_session('review','UTC',false) id")).id;
    const due=(await row(db,"select due_date::text d from review_obligations where checkpoint=7")).d;
    const aid=randomUUID();
    const submit=async(sentence,confirm=false)=>row(db,"select record_review_checked($1,$2,$3,$4,$5,'forgot',$6,'UTC','[]',$7) r",
      [aid,sid,(await session(db,sid)).version,w.id,due,sentence,confirm]);
    let answer=await submit(w.first_sentence); assert.equal(answer.r.production_status,"production_rejected");
    const original=await row(db,"select * from review_attempts where id=$1",[aid]);
    assert.equal((await row(db,"select count(*)::int n from review_obligations where kind='remedial'")).n,1);
    await assert.rejects(db.query("select reveal_review_answer($1)",[aid]),e=>e.code==="23514");
    answer=await submit(w.source_example.toUpperCase()); assert.equal(answer.r.production_status,"production_rejected");
    const near="I use this analysis to understand my monthly learning progress.";
    answer=await submit(near); assert.equal(answer.r.production_status,"near_confirmation_required");
    answer=await row(db,"select save_review_production($1,$2,$3,$4,'UTC',true) r",[aid,sid,(await session(db,sid)).version,near]);
    assert.equal(answer.r.production_status,"saved");
    assert.deepEqual(await row(db,"select * from review_attempts where id=$1",[aid]),original);
    const wf=await open(db,aid,"day7"); const c=await claim(db,wf); await finish(db,c,{score:1,reason:"Synthetic",hints:[],issues:[]});
    await assert.rejects(claim(db,wf,"correct"),e=>e.code==="23514");
    await identity(db,learnerA); await db.query("select reveal_review_answer($1)",[aid]);
    await db.query("select finish_review_feedback($1,$2,$3,null,true,'UTC')",[aid,sid,(await session(db,sid)).version]);
    assert.equal((await row(db,"select review_attempt_is_complete($1) ok",[aid])).ok,true);
    assert.equal((await row(db,"select classification from production_checks")).classification,"near");
  });
  await t.test("legacy insertion paths cannot bypass copies; direct privileged insertion rejects",async()=>{
    const f=await fixture(db,1,7); const w=f.words[0]; await close(db,await session(db,f.sid));
    const sid=(await row(db,"select start_practice_session('review','UTC',false) id")).id;
    const due=(await row(db,"select due_date::text d from review_obligations where checkpoint=7")).d;
    const aid=randomUUID();
    await db.query("select record_review($1,$2,$3,$4,$5,'remembered',$6,'UTC','[]')",[aid,sid,(await session(db,sid)).version,w.id,due,w.first_sentence]);
    assert.equal((await row(db,"select count(*)::int n from review_productions")).n,0);
    await db.query("select finish_review_feedback($1,$2,$3,$4,false,'UTC')",[aid,sid,(await session(db,sid)).version,w.source_example]);
    assert.equal((await row(db,"select count(*)::int n from review_productions")).n,0);
    await db.query("reset role");
    await assert.rejects(db.query("insert into review_productions(attempt_id,user_id,first_sentence) values($1,$2,$3)",[aid,learnerA,w.first_sentence]),e=>e.code==="23514");
  });
  await t.test("review-only exceptional flag cannot permit word inserts; closed incomplete cannot reopen",async()=>{
    await fixture(db); await identity(db,learnerA); const current=await row(db,"select * from study_sessions where status='draft'");
    await close(db,current);
    const sid=(await row(db,"select start_practice_session('review','UTC',true) id")).id;
    await assert.rejects(save(db,sid,(await session(db,sid)).version,{...word("forbidden"),learn_date:current.local_date}),e=>e.code==="42501");
    await assert.rejects(db.query("update study_sessions set status='completed' where id=$1",[current.id]),e=>["23514","55000"].includes(e.code));
  });
  await t.test("new learning acquisition validates actual day, due work and preserves optional paragraph",async()=>{
    const f=await fixture(db); await identity(db,learnerA);
    await db.query("update study_sessions set chosen_words=2,draft=$1 where id=$2",[{learning:{connected_paragraph:"Optional existing batch text."}},f.sid]);
    const today=(await row(db,"select learner_today('UTC')::text d")).d;
    const candidate={...word("new-acquisition"),learn_date:today};
    const current=await session(db,f.sid);
    await assert.rejects(db.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,current.version,{...candidate,learn_date:"2000-01-01"}]),e=>e.code==="23514");
    await db.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,current.version,candidate]);
    assert.equal((await session(db,f.sid)).draft.learning.connected_paragraph,"Optional existing batch text.");
    await db.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,current.version,candidate]);
    assert.equal((await row(db,"select count(*)::int n from words")).n,2);
    const previous=await fixture(db,1,1); await identity(db,learnerA);
    const next={...word("blocked-new-day"),learn_date:today};
    await db.query("update study_sessions set chosen_words=2 where id=$1",[previous.sid]);
    await assert.rejects(db.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[previous.sid,(await session(db,previous.sid)).version,next]),e=>e.code==="23514");
  });
  await t.test("learning save preserves multi-field recovery state and clears only the consumed word draft",async()=>{
    for(const association of ["matching","different","missing_id"]) {
      const f=await fixture(db); await identity(db,learnerA);
      const today=(await row(db,"select learner_today('UTC')::text d")).d;
      const candidate={...word("draft-preservation"),learn_date:today};
      const draft={...candidate,stage:"sentence",review:{key:"pending-review",id:randomUUID(),sentence:"Unsubmitted review evidence."},
        learning:{connected_paragraph:"Keep this paragraph.",wizard_step:"feedback",selected_word:f.words[0].id},
        wizard:{step:"word-batch",index:1},recovery:{unsaved_note:"Keep this recovery note."}};
      if(association==="different") {draft.id=randomUUID(); draft.first_sentence="An unrelated unfinished first sentence.";}
      if(association==="missing_id") delete draft.id;
      await db.query("update study_sessions set chosen_words=2,draft=$1 where id=$2",[draft,f.sid]);
      const before=await session(db,f.sid);
      await db.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,before.version,candidate]);
      const saved=await session(db,f.sid);
      const expected={...draft,learning:{...draft.learning,action_timezone:"UTC",exceptional_date:today}};
      if(association==="matching") for(const key of [...Object.keys(candidate),"stage"]) delete expected[key];
      assert.deepEqual(saved.draft,expected);
      assert.ok(saved.version>before.version);
      // A lost-response retry must not erase work edited after that save.
      const laterDraft={...saved.draft,recovery:{unsaved_note:"Newer local/cloud recovery work."}};
      await db.query("update study_sessions set draft=$1 where id=$2",[laterDraft,f.sid]);
      const later=await session(db,f.sid);
      await db.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,before.version,candidate]);
      assert.deepEqual(await session(db,f.sid),later);
    }
  });
  await t.test("claims leave unrelated workflow revisions and learner evidence unchanged",async()=>{
    const f=await fixture(db,2); const a=await open(db,f.words[0].id); const b=await open(db,f.words[1].id);
    const bCall=await claim(db,b); await finish(db,bCall,{score:2,reason:"Synthetic unrelated evaluation",hints:[],issues:[]});
    await identity(db,learnerA);
    const before=await row(db,"select * from coach_workflows where id=$1",[b]);
    const key=randomUUID(); const aCall=await claim(db,a,"evaluate",key);
    assert.equal((await claim(db,a,"evaluate",key)).call_id,aCall.call_id);
    await identity(db,learnerA);
    assert.deepEqual(await row(db,"select * from coach_workflows where id=$1",[b]),before);
    await db.query("reset role");
    const unchanged=await db.query("update coach_workflows set revision=revision where id=$1 and revision=$2 returning id",[b,before.revision]);
    assert.equal(unchanged.rows.length,1,"an unrelated claim must not invalidate a revision predicate");
    await identity(db,learnerA);
    await db.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[b,randomUUID()]);
    const after=await row(db,"select * from coach_workflows where id=$1",[b]);
    assert.equal(after.revision,before.revision+1,"a real learner transition must still advance revision");
  });
  await t.test("old MVD/review drafts can close later only when same-day qualification already exists",async()=>{
    for(const type of ["MVD","review"]) {
      for(const qualifiedYesterday of [true,false]) {
        const f=await fixture(db,1,3); await identity(db,learnerA); await close(db,await session(db,f.sid));
        await db.query("reset role");
        // Synthetic historical INSERTS model an overnight interruption. No
        // existing evidence is edited and no production clock is overridden.
        const old=(await row(db,"select (learner_today('UTC')-1)::text d")).d;
        const sid=randomUUID();
        await db.query("insert into study_sessions(id,user_id,local_date,session_type) values($1,$2,$3,$4)",[sid,learnerA,old,type]);
        const due=(await row(db,"select due_date::text d from review_obligations where checkpoint=1")).d;
        const aid=randomUUID();
        await db.query("insert into review_attempts(id,user_id,session_id,word_id,scheduled_date,recall,attempted_at,actual_date,timezone,requires_sentence) values($1,$2,$3,$4,$5,'remembered',($6::date+time '12:00') at time zone 'UTC',$6,'UTC',false)",[aid,learnerA,sid,f.words[0].id,due,old]);
        if(qualifiedYesterday) {
          await db.query("insert into review_reveals(attempt_id,user_id,revealed_at) values($1,$2,($3::date+time '12:01') at time zone 'UTC')",[aid,learnerA,old]);
          await db.query("insert into review_feedback(attempt_id,user_id,session_id,actual_date,acknowledged_at) values($1,$2,$3,$4,($4::date+time '12:02') at time zone 'UTC')",[aid,learnerA,sid,old]);
        } else {
          await identity(db,learnerA); await db.query("select reveal_review_answer($1)",[aid]);
          await db.query("select finish_review_feedback($1,$2,$3,null,true,'UTC')",[aid,sid,(await session(db,sid)).version]);
        }
        await identity(db,learnerA);
        const finishPractice=()=>db.query("select complete_practice_session($1,$2,'[]')",[sid,0]);
        if(qualifiedYesterday) {
          await finishPractice();
          const s=await session(db,sid); assert.equal(s.status,"completed");
          assert.notEqual(String(s.local_date),String(s.completion_date));
        } else {
          await assert.rejects(db.query("select complete_practice_session($1,$2,'[]')",[sid,(await session(db,sid)).version]),e=>e.code==="23514");
          assert.equal((await session(db,sid)).status,"draft");
        }
      }
    }
  });
  await t.test("rolled-back provider commit leaves no official result and can recover the original claim",async()=>{
    const f=await fixture(db); const wf=await open(db,f.words[0].id); const c=await claim(db,wf);
    await db.query("begin");
    await finish(db,c,{score:2,reason:"Uncommitted synthetic response",hints:[],issues:[]});
    await db.query("rollback");
    await identity(db,learnerA);
    assert.equal((await row(db,"select evaluation_call_id from coach_workflows where id=$1",[wf])).evaluation_call_id,null);
    assert.equal((await row(db,"select status from coach_results where id=$1",[c.call_id])).status,"running");
    await finish(db,c,{score:1,reason:"First committed response",hints:[],issues:[]});
    await identity(db,learnerA); assert.equal((await row(db,"select score from coach_results where id=$1",[c.call_id])).score,1);
  });
  await t.test("Day 0 direct/view/RPC reads hide accepted correction until explicit reveal, including closed history",async()=>{
    const f=await fixture(db); const wf=await open(db,f.words[0].id);
    await finish(db,await claim(db,wf),{score:2,reason:"Synthetic gated assessment",hints:[],issues:[]});
    await identity(db,learnerA); await db.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[wf,randomUUID()]);
    const c=await claim(db,wf,"correct"); await finish(db,c,{corrected_version:f.words[0].first_sentence,explanation:"Synthetic protected explanation"});
    await identity(db,learnerA);
    assert.equal((await db.query("select corrected_version from coach_calls where id=$1",[c.call_id])).rows.length,0);
    assert.equal((await db.query("select explanation from coach_results where id=$1",[c.call_id])).rows.length,0);
    assert.equal((await row(db,"select coach_day0_state($1) v",[f.words[0].id])).v.correction,null);
    await close(db,await session(db,f.sid)); const historical=await session(db,f.sid);
    await db.query("select coach_reveal($1,'UTC')",[wf]);
    assert.equal((await row(db,"select coach_day0_state($1) v",[f.words[0].id])).v.correction.explanation,"Synthetic protected explanation");
    assert.deepEqual(await session(db,f.sid),historical);
    await identity(db,learnerB);
    await assert.rejects(db.query("select coach_day0_state($1)",[f.words[0].id]),e=>e.code==="42501");
    await identity(db,"","anon");
    await assert.rejects(db.query("select coach_day0_state($1)",[f.words[0].id]),e=>e.code==="42501");
  });
}
