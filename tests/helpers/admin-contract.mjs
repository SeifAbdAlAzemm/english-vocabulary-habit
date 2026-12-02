import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {learnerA,learnerB,identity} from "./database.mjs";
import {fixture,open,claim,finish,row} from "./coach.mjs";
import {INITIAL_ROUTE} from "../../src/features/admin/configuration.ts";
import {privacyToken} from "../../src/features/coach/route-selection.ts";
export async function adminContract(t,{admin,a,b,connect,waitForBlocked}){
 const target="11111111-1111-4111-8111-111111111111";
 const alt={...INITIAL_ROUTE,model:"fixture/english-alt:free",provider:"openrouter/fixture",providerSlug:"fixture",upstream:"Synthetic Provider"};
 const state=async(db=admin)=>{await identity(db,"","service_role");return (await row(db,"select coach_configuration_read($1,$2) s",[learnerA,target])).s;};
 async function setup(count=3){const f=await fixture(admin,count);await admin.query("reset role");await admin.query("delete from coach_private.configuration");
  await admin.query("select coach_private.provision_configuration($1,$2,'disposable','http://127.0.0.1:55321',$3,'free_v1')",[learnerA,target,"coach_m4_"+"0".repeat(32)]);
  await save(INITIAL_ROUTE);await admin.query("reset role");const rev=(await state()).configuration.revision;await admin.query("reset role");
  await admin.query("select coach_private.set_live_approval($1,$2,$3,true,'synthetic approval')",[learnerA,target,rev]);return f;}
 async function save(route=alt,db=admin,revision){revision??=(await state(db)).configuration.revision;await identity(db,"","service_role");return (await row(db,"select coach_configuration_save_route($1,$2,$3,$4,$5) s",[learnerA,target,revision,route,privacyToken(route)])).s;}
 async function limit(n,db=admin,revision){revision??=(await state(db)).configuration.revision;await identity(db,"","service_role");return (await row(db,"select coach_configuration_save_limit($1,$2,$3,$4) s",[learnerA,target,revision,n])).s;}
 const dispatch=async(db,c)=>{await identity(db,"","service_role");return (await row(db,"select coach_dispatch_check($1,$2,$3,$4) r",[learnerA,target,c.call_id,c.lease_token])).r;};
 await t.test("new configuration is absent and disabled; application roles cannot provision or access private state",async()=>{
  await admin.query("reset role");assert.equal((await row(admin,"select count(*)::int n from coach_private.configuration")).n,0);
  for(const role of ["anon","authenticated","service_role"]){await identity(admin,learnerA,role);
   await assert.rejects(admin.query("select * from coach_private.configuration"),e=>e.code==="42501");
   await assert.rejects(admin.query("select coach_private.provision_configuration($1,$2,'hosted','https://synthetic.supabase.co',$3,'free_v1')",[learnerA,target,"hosted_"+"0".repeat(32)]),e=>e.code==="42501");}
  await setup();for(const owner of [learnerB,randomUUID()]){await identity(admin,"","service_role");await assert.rejects(admin.query("select coach_configuration_read($1,$2)",[owner,target]),e=>e.code==="42501");}
  await assert.rejects(admin.query("select coach_configuration_read($1,$2)",[learnerA,randomUUID()]),e=>e.code==="42501");
 });
 await t.test("Admin config persists, fences leases and pending correction, rejects stale saves and never grants approval",async()=>{
  const f=await setup();await limit(10);const wf=await open(admin,f.words[0].id);const c=await claim(a,wf);assert.equal(c.status,"claimed");
  await assert.rejects(save(),/CONFIG_BUSY/);await finish(a,c,{score:2,reason:"Synthetic preservation fixture",hints:[],issues:[]});await assert.rejects(save(),/CONFIG_BUSY/);
  await identity(a,learnerA);await a.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[wf,randomUUID()]);
  const correction=await claim(a,wf,"correct");await finish(a,correction,{corrected_version:f.words[0].first_sentence,explanation:"Synthetic unchanged evidence"});
  await admin.query("reset role");const before=(await row(admin,"select jsonb_agg(to_jsonb(c) order by id) v from coach_calls c")).v;
  const previous=(await state()).configuration.revision;const saved=await save();const restarted=await connect();assert.deepEqual((await state(restarted)).configuration,saved.configuration);
  await assert.rejects(save(INITIAL_ROUTE,admin,previous),/CONFIG_STALE/);assert.equal((await state()).approved,undefined);assert.equal((await state()).live_approved,true);
  await admin.query("reset role");assert.deepEqual((await row(admin,"select jsonb_agg(to_jsonb(c) order by id) v from coach_calls c")).v,before);
  const r=(await state()).configuration.revision;await admin.query("reset role");await admin.query("select coach_private.set_live_approval($1,$2,$3,false,'synthetic revoke')",[learnerA,target,r]);
  await save(INITIAL_ROUTE);await limit(20);assert.equal((await state()).live_approved,false);
 });
 await t.test("daily ledger preserves failures, historical OpenAI reservation, decreases and increases without refunds",async()=>{
  const f=await setup();const wf=await open(admin,f.words[0].id);await limit(2);
  for(let i=0;i<2;i++){const c=await claim(a,wf);assert.equal(c.status,"claimed");await finish(a,c,null,"timeout");}
  assert.equal((await claim(b,wf)).status,"budget_exhausted");await limit(0);assert.equal((await state()).usage.remaining,0);
  await limit(3);const c=await claim(a,wf);assert.equal(c.status,"claimed");await finish(a,c,null,"refusal");assert.equal((await state()).usage.lifetime,3);
  await admin.query("reset role");const prior=await row(admin,`insert into coach_calls(workflow_id,user_id,stage,request_key,attempt_number,started_at,expires_at,budget_date,budget_timezone,mode,provider,model,prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost)
   values($1,$2,'evaluate',$3,4,clock_timestamp()-interval '2 minutes',clock_timestamp()-interval '1 minute',(statement_timestamp() at time zone 'UTC')::date,'UTC','live','openai','historical-fixture','fixture','fixture','fixture',25000,1200,0.4) returning id`,[wf,learnerA,randomUUID()]);
  await admin.query("update coach_calls set status='failed',error_class='timeout',finished_at=clock_timestamp() where id=$1",[prior.id]);
  const old=(await row(admin,"select to_jsonb(c) v from coach_calls c where id=$1",[prior.id])).v;
  await limit(4);const next=await claim(a,wf);assert.equal(next.status,"claimed");await finish(a,next,null,"timeout");
  assert.equal((await state()).usage.used,4);await admin.query("reset role");assert.deepEqual((await row(admin,"select to_jsonb(c) v from coach_calls c where id=$1",[prior.id])).v,old);
 });
 for(const isolation of ["read committed","repeatable read","serializable"]){
  await t.test(`configuration save fences a competing pinned claim under ${isolation}`,async()=>{
   const f=await setup(1),wf=await open(admin,f.words[0].id),rev=(await state()).configuration.revision;
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");await identity(a,"","service_role");await a.query("begin");await save(alt,a,rev);
   const pending=claim(b,wf).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const out=await pending;
   if(isolation==="read committed"){assert.ifError(out.error);assert.equal(out.result.configuration.model,alt.model);}else assert.equal(out.error?.code,"40001");await b.query("rollback");
  });
  await t.test(`daily final slot and at-most-once dispatch under ${isolation}`,async()=>{
   const f=await setup(2);await limit(1);const w1=await open(admin,f.words[0].id),w2=await open(admin,f.words[1].id);
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");await identity(a,"","service_role");await a.query("begin");const c=await claim(a,w1);
   const pending=claim(b,w2).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const out=await pending;
   if(isolation==="read committed"){assert.ifError(out.error);assert.equal(out.result.status,"budget_exhausted");}else assert.equal(out.error?.code,"40001");await b.query("rollback");
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");await a.query("begin");assert.equal((await dispatch(a,c)).allowed,true);
   const duplicate=dispatch(b,c).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const d=await duplicate;
   if(isolation==="read committed"){assert.ifError(d.error);assert.equal(d.result.allowed,false);}else assert.equal(d.error?.code,"40001");await b.query("rollback");assert.equal((await dispatch(a,c)).allowed,false);
  });
  await t.test(`configuration-only saves fence stale snapshots without workflows under ${isolation}`,async()=>{
   await setup();await admin.query("reset role");await admin.query("delete from coach_workflows");const rev=(await state()).configuration.revision;
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");await identity(a,"","service_role");await a.query("begin");await limit(4,a,rev);
   const pending=limit(5,b,rev).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const out=await pending;
   if(isolation==="read committed")assert.match(out.error?.message??"",/CONFIG_STALE/);else assert.equal(out.error?.code,"40001");await b.query("rollback");assert.equal((await state()).usage.limit,4);
  });
  await t.test(`emergency disable fences waiting claim and dispatch under ${isolation}`,async()=>{
   const f=await setup(2),wf=await open(admin,f.words[0].id),c=await claim(a,wf),other=await open(admin,f.words[1].id);
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");
   await identity(a,"","service_role");await a.query("begin");await a.query("select coach_emergency_disable($1,$2)",[learnerA,target]);
   const pending=dispatch(b,c).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const out=await pending;
   if(isolation==="read committed"){assert.ifError(out.error);assert.equal(out.result.allowed,false);}else assert.equal(out.error?.code,"40001");await b.query("rollback");
   assert.equal((await claim(b,other)).status,"configuration_missing");
   // A second fixture races disable against claim acquisition itself.
   const next=await setup(1),nextWf=await open(admin,next.words[0].id);
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");
   await identity(a,"","service_role");await a.query("begin");await a.query("select coach_emergency_disable($1,$2)",[learnerA,target]);
   const waiting=claim(b,nextWf).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const denied=await waiting;
   if(isolation==="read committed"){assert.ifError(denied.error);assert.equal(denied.result.status,"configuration_missing");}else assert.equal(denied.error?.code,"40001");await b.query("rollback");
  });
  await t.test(`claim blocks a waiting save; authorized dispatch precedes a waiting disable under ${isolation}`,async()=>{
   const f=await setup(1),wf=await open(admin,f.words[0].id),rev=(await state()).configuration.revision;
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");
   await identity(a,"","service_role");await a.query("begin");const c=await claim(a,wf);
   const saving=limit(9,b,rev).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const saved=await saving;
   if(isolation==="read committed")assert.match(saved.error?.message??"",/CONFIG_BUSY/);else assert.equal(saved.error?.code,"40001");await b.query("rollback");
   await identity(b,"","service_role");await b.query(`begin isolation level ${isolation}`);await b.query("select 1");
   await a.query("begin");assert.equal((await dispatch(a,c)).allowed,true);
   const disabling=b.query("select coach_emergency_disable($1,$2)",[learnerA,target]).then(result=>({result}),error=>({error}));await waitForBlocked();await a.query("commit");const disabled=await disabling;
   if(isolation==="read committed"){assert.ifError(disabled.error);await b.query("commit");}else {assert.equal(disabled.error?.code,"40001");await b.query("rollback");await b.query("select coach_emergency_disable($1,$2)",[learnerA,target]);}
   await finish(a,c,{score:2,reason:"Dispatch authorized before competing disable",hints:[],issues:[]});assert.equal((await state()).usage.successful,1);
  });
 }
 await t.test("UTC accounting excludes yesterday and tomorrow, includes expired attempts, and ignores session timezone",async()=>{
  const f=await setup(1),wf=await open(admin,f.words[0].id);await limit(1);await admin.query("reset role");
  for(const offset of [-1,1,0]){
   const c=await row(admin,`insert into coach_calls(workflow_id,user_id,stage,request_key,attempt_number,started_at,expires_at,budget_date,budget_timezone,mode,provider,model,prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost)
    values($1,$2,'evaluate',$3,$4,clock_timestamp()-interval '2 minutes',clock_timestamp()-interval '1 minute',(statement_timestamp() at time zone 'UTC')::date+$5::integer,'UTC','live',$6,$7,'coach.evaluate.v1','production.rubric.v1','coach.schema.v1',30000,4096,0) returning id`,[wf,learnerA,randomUUID(),offset+2,offset,INITIAL_ROUTE.provider,INITIAL_ROUTE.model]);
   await admin.query("update coach_calls set status='expired',finished_at=clock_timestamp() where id=$1",[c.id]);
  }
  await a.query("set timezone='Pacific/Kiritimati'");assert.equal((await claim(a,wf)).status,"budget_exhausted");assert.equal((await state()).usage.used,1);
  await limit(2);const c=await claim(a,wf);assert.equal(c.status,"claimed");await admin.query("reset role");
  const timing=await row(admin,"select budget_date=(statement_timestamp() at time zone 'UTC')::date same_day,budget_timezone from coach_calls where id=$1",[c.call_id]);assert.equal(timing.same_day,true);assert.equal(timing.budget_timezone,"UTC");await finish(a,c,null,"timeout");await a.query("set timezone='UTC'");
 });
 await t.test("lease freshness is sampled after lock waiting and physical fences keep logical revision stable",async()=>{
  const f=await setup(1),wf=await open(admin,f.words[0].id);await admin.query("reset role");
  const old=await row(admin,`insert into coach_calls(workflow_id,user_id,stage,request_key,attempt_number,expires_at,budget_date,budget_timezone,mode,provider,model,prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost)
   values($1,$2,'evaluate',$3,1,clock_timestamp()+interval '200 milliseconds',(statement_timestamp() at time zone 'UTC')::date,'UTC','live',$4,$5,'coach.evaluate.v1','production.rubric.v1','coach.schema.v1',30000,4096,0) returning id`,[wf,learnerA,randomUUID(),INITIAL_ROUTE.provider,INITIAL_ROUTE.model]);
  const before=(await state()).configuration;await identity(a,"","service_role");await a.query("begin");await a.query("select coach_emergency_disable($1,$2)",[learnerA,target]);
  // Roll back the disable after the blocked claim's old lease has elapsed.
  const pending=claim(b,wf);await waitForBlocked();await admin.query("select pg_sleep(0.25)");await a.query("rollback");const c=await pending;assert.equal(c.status,"claimed");
  assert.deepEqual((await state()).configuration,before);await admin.query("reset role");assert.equal((await row(admin,"select status from coach_calls where id=$1",[old.id])).status,"expired");await finish(b,c,null,"timeout");
 });
 await t.test("disable rejects subsequent dispatch and Admin saves, while a valid authorized response can commit",async()=>{
  const f=await setup(2),wf=await open(admin,f.words[0].id),c=await claim(a,wf);assert.equal((await dispatch(a,c)).allowed,true);
  await identity(b,"","service_role");await b.query("select coach_emergency_disable($1,$2)",[learnerA,target]);
  assert.equal((await dispatch(a,c)).allowed,false);await assert.rejects(limit(50),/CONFIG_DISABLED/);
  await finish(a,c,{score:2,reason:"Authorized before emergency disable",hints:[],issues:[]});
  assert.equal((await claim(a,await open(admin,f.words[1].id))).status,"configuration_missing");
  assert.equal((await state()).usage.successful,1);
 });
}
