import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { learnerA, learnerB, identity } from "./database.mjs";
import { fixture, open, claim, finish, row } from "./coach.mjs";
import { INITIAL_ROUTE, configurationSaveSQL, settingReadSQL, dynamicPolicySQL } from "../../src/features/admin/configuration.ts";
import { usageReadSQL, UTC_DAY_SQL } from "../../src/features/admin/usage.ts";

export async function adminContract(t, {admin,a,b,connect,waitForBlocked}) {
  await t.test("Admin config persists, fences pending/in-flight work, preserves history and has one daily quota across models", async()=>{
    const f=await fixture(admin,3); await admin.query("reset role"); await admin.query("delete from auth.users where id=$1",[learnerB]);
    const workflows=[]; for(const w of f.words) workflows.push(await open(admin,w.id));
    const marker=`orfree_${randomUUID().replaceAll("-","")}`;
    const alternate={...INITIAL_ROUTE,model:"fixture/english-alt:free",provider:"openrouter/fixture",providerSlug:"fixture",upstream:"Synthetic Provider"};
    let revision="initial";
    async function save(route=alternate,db=admin,limit=10) {
      const next={revision:randomUUID(),route,updated_at:new Date().toISOString(),daily_request_limit:limit};
      await db.query("reset role"); await db.query(configurationSaveSQL(learnerA,marker,revision,next)); revision=next.revision; return next;
    }
    await save(INITIAL_ROUTE);
    const c=await claim(a,workflows[0]); assert.equal(c.status,"claimed");
    await assert.rejects(save(),/CONFIG_BUSY/); await admin.query("rollback");
    await finish(a,c,{score:2,reason:"Offline admin preservation fixture",hints:[],issues:[]});
    await assert.rejects(save(),/CONFIG_BUSY/); await admin.query("rollback");
    await identity(a,learnerA); await a.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[workflows[0],randomUUID()]);
    const correction=await claim(a,workflows[0],"correct");
    await finish(a,correction,{corrected_version:f.words[0].first_sentence,explanation:"Offline history fixture"});
    await admin.query("reset role");
    const before=(await row(admin,"select jsonb_agg(to_jsonb(c) order by id) data from coach_calls c")).data;
    const old=revision; const next=await save();
    assert.deepEqual((await row(admin,"select jsonb_agg(to_jsonb(c) order by id) data from coach_calls c")).data,before);
    const restarted=await connect();
    assert.deepEqual((await row(restarted,`select ${settingReadSQL} cfg`)).cfg,next);
    await assert.rejects(admin.query(configurationSaveSQL(learnerA,marker,old,{...next,revision:randomUUID()})),/CONFIG_STALE/); await admin.query("rollback");
    const newClaim=await claim(restarted,workflows[1]); assert.equal(newClaim.configuration.model,alternate.model); assert.equal(newClaim.configuration.provider,alternate.provider);
    await finish(restarted,newClaim,null,"timeout");
    // Existing failed calls, accepted calls, and different providers all count.
    for(let i=0;i<6;i++) { const call=await claim(a,workflows[1]); assert.equal(call.status,"claimed"); await finish(a,call,null,"refusal"); }
    await save(INITIAL_ROUTE); // 9 attempts across two routes, never reset.
    await identity(a,"","service_role"); await identity(b,"","service_role");
    await a.query("begin"); const tenth=await claim(a,workflows[2]); assert.equal(tenth.status,"claimed");
    const other=claim(b,workflows[1]); await waitForBlocked(); await a.query("commit");
    assert.equal((await other).status,"budget_exhausted");
    await finish(a,tenth,null,"timeout"); await save(alternate);
    assert.equal((await claim(restarted,workflows[1])).status,"budget_exhausted");
    await admin.query("reset role"); assert.equal((await row(admin,"select count(*)::int n from coach_calls")).n,10);
    // Lowering below already-used quota gives no refunds; raising it preserves
    // both provider ledgers and existing immutable evaluations.
    await save(alternate,admin,0);assert.equal((await claim(a,workflows[1])).status,"budget_exhausted");
    await save(alternate,admin,20);const retry=await claim(a,workflows[1]);assert.equal(retry.status,"claimed");await finish(a,retry,null,"refusal");
    assert.equal((await row(admin,`select ${usageReadSQL()} u`)).u.used,11);
    for(const role of ["anon","authenticated","service_role"]) {
      await identity(admin,"",role);
      await assert.rejects(admin.query("alter database postgres set vocabulary.coach_route to '{}'"),e=>e.code==="42501");
      await assert.rejects(admin.query("select coach_private.policy()"),e=>e.code==="42501");
    }
    await admin.query("reset role");
    await admin.query(dynamicPolicySQL(learnerA,marker,false));
    await assert.rejects(save(),/CONFIG_DISABLED/);await admin.query("rollback");
    // No settings leak to following tests or the developer database.
    await admin.query("alter database postgres reset vocabulary.coach_route");
  });
  await t.test("daily accounting rolls over in UTC, counts expired claims, and excludes preserved OpenAI charges",async()=>{
    const f=await fixture(admin,2);await admin.query("reset role");await admin.query("delete from auth.users where id=$1",[learnerB]);await admin.query("alter database postgres reset vocabulary.coach_route");
    const wf=await open(admin,f.words[0].id),freshWorkflow=await open(admin,f.words[1].id);await admin.query("reset role");
    // Synthetic historical transport evidence ONLY in this fresh native cluster.
    for(const [provider,offset,status,cost] of [["openrouter/baidu",-1,"failed",0],["openrouter/nvidia",0,"failed",0],["openrouter/baidu",0,"expired",0],["openai",0,"failed",0.4],["openrouter/nvidia",0,"stale",0],["openrouter/nvidia",0,"running",0]]) {
      const call=await row(admin,`insert into coach_calls(workflow_id,user_id,stage,request_key,attempt_number,started_at,expires_at,budget_date,budget_timezone,mode,provider,model,prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost)
        values($1,$2,'evaluate',$3,(select count(*)+1 from coach_calls),clock_timestamp()+($4::integer*interval '1 day')-interval '120 seconds',clock_timestamp()+($4::integer*interval '1 day')-interval '60 seconds',${UTC_DAY_SQL}+$4::integer,'UTC','live',$5,'historical-fixture','fixture','fixture','fixture',25000,1200,$6) returning id`,[wf,learnerA,randomUUID(),offset,provider,cost]);
      if(status!=="running")await admin.query("update coach_calls set status=$1,error_class=case when $1='failed' then 'timeout' end,finished_at=clock_timestamp() where id=$2",[status,call.id]);
    }
    const before=(await row(admin,"select jsonb_agg(to_jsonb(c) order by id) v from coach_calls c")).v;
    const marker=`orfree_${randomUUID().replaceAll("-","")}`;
    await admin.query(configurationSaveSQL(learnerA,marker,"initial",{revision:randomUUID(),route:INITIAL_ROUTE,updated_at:new Date().toISOString(),daily_request_limit:5}));
    const usage=(await row(admin,`select ${usageReadSQL()} u`)).u;assert.equal(usage.used,4);assert.equal(usage.lifetime,5);assert.equal(usage.failed,5);assert.equal(usage.running,0);
    const tomorrow=(await row(admin,`select ${usageReadSQL(`(${UTC_DAY_SQL}+1)`)} u`)).u;assert.equal(tomorrow.used,0);assert.equal(tomorrow.lifetime,5);assert.equal(tomorrow.failed,5);
    const next=await claim(a,freshWorkflow);assert.equal(next.status,"claimed","Existing OpenAI request/reservation must not consume the OpenRouter quota");await finish(a,next,null,"timeout");
    assert.equal((await claim(a,freshWorkflow)).status,"budget_exhausted");
    await admin.query("reset role");assert.deepEqual((await row(admin,"select jsonb_agg(to_jsonb(c) order by id) v from coach_calls c where id=any($1::uuid[])",[before.map(c=>c.id)])).v,before);
    assert.equal((await row(admin,"select sum(reserved_cost)::text v from coach_calls where provider='openai'")).v,"0.40000000");
    await admin.query("alter database postgres reset vocabulary.coach_route");
  });
  for(const isolation of ["read committed","repeatable read","serializable"]) await t.test(`daily shared limit fences two competing claims under ${isolation}`,async()=>{
    const f=await fixture(admin,2);await admin.query("reset role");await admin.query("delete from auth.users where id=$1",[learnerB]);await admin.query("alter database postgres reset vocabulary.coach_route");
    const workflows=[];for(const w of f.words)workflows.push(await open(admin,w.id));await admin.query("reset role");
    await admin.query(configurationSaveSQL(learnerA,`orfree_${randomUUID().replaceAll("-","")}`,"initial",{revision:randomUUID(),route:INITIAL_ROUTE,daily_request_limit:1,updated_at:new Date().toISOString()}));
    await identity(a,"","service_role");await identity(b,"","service_role");
    await b.query(`begin isolation level ${isolation}`);await b.query("select 1");await a.query("begin");
    const first=await claim(a,workflows[0]);assert.equal(first.status,"claimed");
    const competing=claim(b,workflows[1]).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const outcome=await competing;
    if(isolation==="read committed"){assert.ifError(outcome.error);assert.equal(outcome.result.status,"budget_exhausted");}else assert.equal(outcome.error?.code,"40001");
    await b.query("rollback");await admin.query("reset role");assert.equal((await row(admin,`select ${usageReadSQL()} u`)).u.used,1);await admin.query("alter database postgres reset vocabulary.coach_route");
  });
  for(const isolation of ["read committed","repeatable read","serializable"]) await t.test(`configuration save fences a competing pinned claim under ${isolation}`,async()=>{
    const f=await fixture(admin,1);await admin.query("reset role");await admin.query("delete from auth.users where id=$1",[learnerB]);
    await admin.query("alter database postgres reset vocabulary.coach_route");
    const wf=await open(admin,f.words[0].id), marker=`orfree_${randomUUID().replaceAll("-","")}`;
    const first={revision:randomUUID(),route:INITIAL_ROUTE,updated_at:new Date().toISOString()};
    await admin.query("reset role");await admin.query(configurationSaveSQL(learnerA,marker,"initial",first));
    const next={...first,revision:randomUUID(),route:{...INITIAL_ROUTE,model:"fixture/next:free",provider:"openrouter/fixture",providerSlug:"fixture",upstream:"Synthetic Provider"}};
    await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");
    await a.query("reset role");await a.query("begin");
    await a.query(configurationSaveSQL(learnerA,marker,first.revision,next).replace(/^begin;/,"").replace(/commit;$/,""));
    const competing=claim(b,wf).then(result=>({result}),error=>({error}));
    await waitForBlocked();await a.query("commit");const outcome=await competing;
    if(isolation==="read committed"){assert.ifError(outcome.error);assert.equal(outcome.result.configuration.model,next.route.model);assert.equal(outcome.result.configuration.provider,next.route.provider);}
    else assert.equal(outcome.error?.code,"40001");
    await b.query("rollback");await admin.query("reset role");await admin.query("alter database postgres reset vocabulary.coach_route");
  });
}
