import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { identitySchema, migrationSql, identity, learnerA, learnerB, word, save, session, close } from "./helpers/database.mjs";
import { policy, row } from "./helpers/coach.mjs";
import { parseDay7Request } from "../src/features/coach/contracts.ts";
import { runDay7 } from "../src/features/coach/service.ts";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { createFakeProvider, FAKE_PROVENANCE } from "../src/features/coach/engine/fake.ts";
import { VERSIONS, PROMPT_VERSIONS } from "../src/features/coach/engine/config.ts";
import { DAY7_MOCK_FIXTURES } from "../src/features/coach/mock-fixtures.ts";

test("Day +7 action contract excludes owner overrides, classification, fabricated grades and all Stage 2 operations", () => {
  const id=randomUUID(), key=randomUUID();
  for(const input of [{operation:"correct",key,timezone:"UTC"},{operation:"choose",key,timezone:"UTC",choice:{kind:"no_correction_needed"}},
    {operation:"reveal",timezone:"UTC"},{operation:"evaluate",key,timezone:"UTC",score:2},{operation:"load",user_id:learnerA},
    {operation:"evaluate",key,timezone:"UTC",classification:"no_match"}]) assert.throws(()=>parseDay7Request(id,input));
  assert.deepEqual(parseDay7Request(id,{operation:"evaluate",key,timezone:"UTC"}),{operation:"evaluate",key,timezone:"UTC"});
});

test("Day +7 service uses immutable existing production and independent review/evaluation axes",async t=>{
  const db=new PGlite();t.after(()=>db.close());await db.exec(identitySchema);await db.exec(await migrationSql());
  const fixtureId=`coach_m4_${randomUUID().replaceAll("-","")}`;
  const cfg={fixture_id:fixtureId,provider:FAKE_PROVENANCE.provider,model:FAKE_PROVENANCE.model,engine_version:VERSIONS.engine,
    prompt_versions:PROMPT_VERSIONS,rubric_version:VERSIONS.rubric,schema_version:VERSIONS.schema};
  const request=()=>({operation:"evaluate",key:randomUUID(),timezone:"UTC"});
  async function setup(sentence="My analysis identifies three useful patterns.",options={}){
    await db.query("reset role");await db.query("truncate auth.users cascade");await db.query("insert into auth.users values($1),($2)",[learnerA,learnerB]);await policy(db,{...cfg,...options.policy});
    await identity(db,learnerA);
    const date=(await row(db,"select (learner_today('UTC')-7)::text d")).d;
    const sid=(await row(db,"select start_study_session($1,true) id",[date])).id;
    const w={...word(options.target??"analysis"),learn_date:date,first_sentence:options.first??"My analysis of the weekly results helps our team plan."};
    await save(db,sid,0,w);await close(db,await session(db,sid));
    const review=(await row(db,"select start_practice_session('review','UTC',false) id")).id;
    const aid=randomUUID();
    const due=options.extra?null:(await row(db,"select due_date::text d from review_obligations where word_id=$1 and checkpoint=7",[w.id])).d;
    await db.query("select record_review_checked($1,$2,$3,$4,$5,'forgot',$6,'UTC','[]',false)",[aid,review,(await session(db,review)).version,w.id,due,sentence]);
    async function asOwner(sql,args=[]){await identity(db,learnerA);return db.query(sql,args);}
    async function asServer(sql,args=[]){await identity(db,"","service_role");return db.query(sql,args);}
    const repo={
      load:async()=>{
        await identity(db,learnerA);
        const source=await row(db,`select a.*,p.first_sentence,w.target,exists(select 1 from review_obligations o where o.user_id=a.user_id and o.word_id=a.word_id and o.due_date=a.scheduled_date and o.checkpoint=7) eligible from review_attempts a join review_productions p on p.attempt_id=a.id join words w on w.id=a.word_id where a.id=$1`,[aid]);
        if(!source?.eligible)throw new Error("Not an owned Day +7 source");
        const marker=(await row(db,"select coach_day0_state($1) v",[w.id])).v;
        const wf=await row(db,"select * from coach_workflows where day7_attempt_id=$1 and purpose='day7'",[aid]);
        const calls=wf?(await db.query("select * from coach_results where workflow_id=$1 order by started_at desc,id desc",[wf.id])).rows:[];
        const accepted=calls.find(c=>c.id===wf?.evaluation_call_id&&c.status==="accepted"),latest=calls[0];
        return {word:{id:aid,target:source.target,first_sentence:source.first_sentence},session:{id:review,status:(await session(db,review)).status,type:"review"},
          fixture_id:marker.fixture_id,workflow:wf??null,evaluation:accepted?{score:accepted.score,reason:accepted.reason,hints:accepted.hints,issues:accepted.issues}:null,
          correction:null,provenance:accepted?{mode:accepted.mode,provider:accepted.provider,model:accepted.model,prompt_version:accepted.prompt_version,rubric_version:accepted.rubric_version,schema_version:accepted.schema_version,engine_version:null}:null,
          transport:latest?{stage:latest.stage,status:latest.status,error_class:latest.error_class}:null,
          independence:await row(db,"select classification,historical,comparison_version,near_confirmed_at from production_checks where attempt_id=$1",[aid])??null};
      },
      providerAllowed:state=>state.fixture_id===fixtureId,
      prepareEvaluation:async()=>{await asServer("select annotate_production($1,$2)",[learnerA,aid]);},
      open:async()=>(await asServer("select coach_open($1,'day7',$2) id",[learnerA,aid])).rows[0].id,
      claim:async(wf,stage,key,tz)=>(await asServer("select coach_claim($1,$2,$3,$4,$5) v",[learnerA,wf,stage,key,tz])).rows[0].v,
      finish:async(call,result,error,usage={})=>{await asServer("select coach_finish($1,$2,$3,$4::jsonb,$5,$6::jsonb)",[learnerA,call.call_id,call.lease_token,result===null?null:JSON.stringify(result),error??null,JSON.stringify(usage)]);},
      choose:async()=>{throw new Error("Stage 2 must never run");},reveal:async()=>{throw new Error("Stage 2 must never run");},
    };
    let calls=0;const inputs=[];
    const engine=config=>createCoachEngine(async req=>{calls++;inputs.push(JSON.parse(req.input_json));return createFakeProvider(DAY7_MOCK_FIXTURES)(req);},config);
    async function snapshot(){await db.query("reset role");const out={};for(const table of ["words","study_sessions","review_attempts","review_productions","review_reveals","review_feedback","review_obligations"])out[table]=(await db.query(`select to_jsonb(t) v from ${table} t order by to_jsonb(t)::text`)).rows;return out;}
    async function check(){await asOwner("select reveal_review_answer($1)",[aid]);await asOwner("select finish_review_feedback($1,$2,$3,null,true,'UTC')",[aid,review,(await session(db,review)).version]);}
    return {repo,run:r=>runDay7(repo,r,engine),engine,w,aid,review,snapshot,check,calls:()=>calls,inputs};
  }
  await t.test("saved Stage 1 score/provenance are replayed without replacing recall, production or review completion",async()=>{
    const f=await setup(),before=await f.snapshot();const result=await f.run(request());
    assert.equal(result.state.stage,"evaluated");assert.equal(result.state.evaluation.score,2);assert.equal(f.calls(),1);
    assert.deepEqual(f.inputs,[{purpose:"day7",target_word:"analysis",first_sentence:"My analysis identifies three useful patterns."}]);
    assert.ok(!("choice" in result.state)&&!("correction" in result.state)&&!("revealed_at" in result.state));
    assert.equal(result.state.provenance.prompt_version,PROMPT_VERSIONS.evaluate);assert.equal(result.state.independence.historical,false);
    assert.deepEqual(await f.snapshot(),before);await f.run(request());assert.equal(f.calls(),1);
    await f.check();await identity(db,learnerA);assert.equal((await row(db,"select review_attempt_is_complete($1) ok",[f.aid])).ok,true);
    const after=await f.snapshot();await f.run({operation:"load"});assert.deepEqual(await f.snapshot(),after);
    await db.query("reset role");assert.equal((await row(db,"select engine_version from coach_calls where status='accepted'")).engine_version,VERSIONS.engine);
  });
  for(const [score,target,sentence] of [[0,"analysis","Our team discussed the report yesterday."],[1,"derive","We derive our estimate of last month's measurements."]])await t.test(`score ${score} is Stage 1 only`,async()=>{
    const f=await setup(sentence,{target,first:target==="derive"?"We derive ideas from several reports.":undefined});
    assert.equal((await f.run(request())).state.evaluation.score,score);
    const before=await f.snapshot();for(const operation of ["correct","choose","reveal"])assert.equal((await runDay7(f.repo,{...request(),operation},f.engine)).notice.code,"invalid_transition");
    assert.deepEqual(await f.snapshot(),before);assert.equal(f.calls(),1);
  });
  for(const code of ["timeout","provider_unavailable","configuration_missing"])await t.test(`${code} leaves a checked review complete and preserves original recall/remedial`,async()=>{
    const sentence=code==="configuration_missing"?"An unknown independent analysis has no fixture.":`This independent analysis tests ${code}.`;
    const f=await setup(sentence);await f.check();const before=await f.snapshot();const result=await f.run(request());
    assert.equal(result.state.evaluation,null);assert.equal(result.notice.code,code);assert.deepEqual(await f.snapshot(),before);
    await identity(db,learnerA);assert.equal((await row(db,"select review_attempt_is_complete($1) ok",[f.aid])).ok,true);
  });
  await t.test("Extra Practice production cannot create an official Day +7 workflow",async()=>{
    const f=await setup(undefined,{extra:true});const result=await f.run(request());assert.equal(result.state,null);assert.equal(f.calls(),0);
    await identity(db,"","service_role");await assert.rejects(db.query("select coach_open($1,'day7',$2)",[learnerA,f.aid]),e=>e.code==="23514");
  });
  await t.test("failed commit is unscored; lost accepted response reloads the first result",async()=>{
    const f=await setup(),finish=f.repo.finish;let fail=true;
    f.repo.finish=async(...args)=>{if(args[1]&&fail){fail=false;throw new Error("Injected precommit failure");}return finish(...args);};
    const before=await f.snapshot();assert.equal((await f.run(request())).state.evaluation,null);assert.deepEqual(await f.snapshot(),before);
    f.repo.finish=async(...args)=>{await finish(...args);throw new Error("Injected postcommit lost response");};
    assert.equal((await f.run(request())).state.evaluation.score,2);assert.equal((await f.run(request())).state.evaluation.score,2);assert.equal(f.calls(),2);
    assert.deepEqual(await f.snapshot(),before);
  });
  await t.test("active claims do not call twice, expired/stale commits cannot win, and explicit retry recovers",async()=>{
    // The active-claim assertion needs a normal lease: a 100-ms lease can expire
    // while the full parallel suite is scheduling this test. Exercise expiry
    // separately by delaying a provider result beyond its deliberately short lease.
    const f=await setup(),wf=await f.repo.open(),key=randomUUID();
    const active=await f.repo.claim(wf,"evaluate",key,"UTC");assert.equal((await f.run(request())).notice.code,"in_progress");assert.equal(f.calls(),0);
    await f.repo.finish(active,null,"timeout");
    const finish=f.repo.finish;let delayed=true;
    f.repo.finish=async(...args)=>{if(args[1]&&delayed){delayed=false;await new Promise(resolve=>setTimeout(resolve,130));}return finish(...args);};
    await policy(db,{...cfg,lease_ms:100,timeout_ms:50});assert.equal((await f.run(request())).state.evaluation,null);
    await policy(db,cfg);assert.equal((await f.run(request())).state.evaluation.score,2);
  });
});
