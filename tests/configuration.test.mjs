import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
import {identitySchema,identity,learnerA,learnerB,migrationSql} from "./helpers/database.mjs";
import {fixture,open,claim,finish,row} from "./helpers/coach.mjs";
import {INITIAL_ROUTE} from "../src/features/admin/configuration.ts";
import {privacyToken} from "../src/features/coach/route-selection.ts";
const migration="supabase/migrations/20261127000100_slice03_hosted_configuration.sql";
const target="11111111-1111-4111-8111-111111111111",marker="coach_m4_"+"0".repeat(32);
const tables=["words","study_sessions","review_obligations","review_attempts","review_productions","review_reveals","review_feedback","coach_workflows","coach_calls","day0_recalls","production_checks"];
async function snapshot(db){await db.query("reset role");const out={};for(const t of tables)out[t]=(await db.query(`select to_jsonb(t)-'dispatched_at' v from public.${t} t order by to_jsonb(t)::text`)).rows;return out;}
test("fresh private store defaults, operator authority, owner/target isolation and free-only saves",async t=>{
 const db=new PGlite();t.after(()=>db.close());await db.exec(identitySchema);await db.exec(await migrationSql());
 assert.equal((await row(db,"select count(*)::int n from coach_private.configuration")).n,0);
 await db.query("insert into auth.users values($1),($2)",[learnerA,learnerB]);
 await db.query("select coach_private.provision_configuration($1,$2,'disposable','http://127.0.0.1:55321',$3,'free_v1')",[learnerA,target,marker]);
 await identity(db,"","service_role");let s=(await row(db,"select coach_configuration_read($1,$2) s",[learnerA,target])).s;
 assert.equal(s.configuration.route,null);assert.equal(s.configuration.daily_request_limit,20);assert.equal(s.live_approved,false);assert.equal(s.mock_enabled,false);
 for(const role of ["anon","authenticated","service_role"]){await identity(db,learnerA,role);await assert.rejects(db.query("select * from coach_private.configuration"),e=>e.code==="42501");await assert.rejects(db.query("select coach_private.set_live_approval($1,$2,$3,true,'forged')",[learnerA,target,s.configuration.revision]),e=>e.code==="42501");}
 await identity(db,"","service_role");for(const route of [{...INITIAL_ROUTE,model:"fixture/paid"},{...INITIAL_ROUTE,provider:"openai"},{...INITIAL_ROUTE,privacy:null}])await assert.rejects(db.query("select coach_configuration_save_route($1,$2,$3,$4,$5)",[learnerA,target,s.configuration.revision,route,JSON.parse(privacyToken(INITIAL_ROUTE))]));
 await db.query("select coach_configuration_save_route($1,$2,$3,$4,$5)",[learnerA,target,s.configuration.revision,INITIAL_ROUTE,JSON.parse(privacyToken(INITIAL_ROUTE))]);
 s=(await row(db,"select coach_configuration_read($1,$2) s",[learnerA,target])).s;assert.equal(s.live_approved,false);
 await assert.rejects(db.query("select coach_configuration_read($1,$2)",[learnerB,target]),e=>e.code==="42501");
 await db.query("reset role");
 await assert.rejects(db.query("update coach_private.configuration set privacy_ack=null where owner_id=$1",[learnerA]),e=>e.code==="23514");
 await assert.rejects(db.query("update coach_private.configuration set target_id=$1 where owner_id=$2",[randomUUID(),learnerA]),/immutable/);
});

test("Local import retains a privately verified historical acknowledgment time",async t=>{
 const db=new PGlite();t.after(()=>db.close());await db.exec(identitySchema);await db.exec(await migrationSql(true));await db.query("insert into auth.users values($1)",[learnerA]);
 const saved={revision:randomUUID(),route:INITIAL_ROUTE,daily_request_limit:0,updated_at:null};
 const dbname=(await row(db,"select current_database() n")).n;await db.exec(`alter database "${dbname}" set vocabulary.coach_route to '${JSON.stringify(saved)}';`);
 await db.exec(await readFile(migration,"utf8"));
 await db.query("select coach_private.import_local_v2($1,$2,'http://127.0.0.1:54321',$3)",[learnerA,target,{configuration:saved,owner_id:learnerA,policy_version:2,installation_marker:"orfree_"+"0".repeat(32),verified_policy_hash:"b".repeat(64),emergency_disabled:false,privacy_acknowledged_at:"2026-11-20T12:30:00Z"}]);
 const c=await row(db,"select privacy_acknowledged_at,daily_request_limit,live_approved from coach_private.configuration");assert.equal(new Date(c.privacy_acknowledged_at).toISOString(),"2026-11-20T12:30:00.000Z");assert.equal(c.daily_request_limit,0);assert.equal(c.live_approved,false);
});
test("configured Slice 03 Local import validates policy version and preserves eleven evidence tables without live enablement",async t=>{
 const db=new PGlite();t.after(()=>db.close());await db.exec(identitySchema);await db.exec(await migrationSql(true));
 const f=await fixture(db,2),wf=await open(db,f.words[0].id),accepted=await claim(db,wf);await finish(db,accepted,{score:2,reason:"Synthetic immutable first score",hints:[],issues:[]});
 const pending=await claim(db,await open(db,f.words[1].id));await db.query("reset role");
 const historical=await row(db,"insert into coach_calls(workflow_id,user_id,stage,request_key,attempt_number,started_at,expires_at,budget_date,budget_timezone,mode,provider,model,prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost) values($1,$2,'evaluate',$3,2,clock_timestamp()-interval '1 day',clock_timestamp()-interval '1 day'+interval '60 seconds',(statement_timestamp() at time zone 'UTC')::date-1,'UTC','live','openai','historical-fixture','fixture','fixture','fixture',25000,1200,0.4) returning id",[wf,learnerA,randomUUID()]);
 await db.query("update coach_calls set status='failed',error_class='rate_limited',finished_at=clock_timestamp() where id=$1",[historical.id]);
 const saved={revision:randomUUID(),route:INITIAL_ROUTE,daily_request_limit:37,updated_at:"2026-11-26T10:00:00Z"};
 const dbname=(await row(db,"select current_database() n")).n;
 await db.exec(`alter database "${dbname}" set vocabulary.coach_route to '${JSON.stringify(saved)}';`);
 const before=await snapshot(db);await db.exec(await readFile(migration,"utf8"));assert.deepEqual(await snapshot(db),before);
 const snap={configuration:saved,owner_id:learnerA,policy_version:2,installation_marker:"orfree_"+"0".repeat(32),verified_policy_hash:"a".repeat(64),emergency_disabled:true};
 const missingVersion={...snap};delete missingVersion.policy_version;
 for(const [name,input] of [["missing",missingVersion],["JSON-null",{...snap,policy_version:null}],["old",{...snap,policy_version:1}],["future",{...snap,policy_version:3}],["incorrect string",{...snap,policy_version:"wrong"}]]){
  await t.test(`rejects ${name} policy version atomically`,async()=>{
   await assert.rejects(db.query("select coach_private.import_local_v2($1,$2,'http://127.0.0.1:54321',$3)",[learnerA,target,input]),e=>e.code==="23514");
   assert.equal((await row(db,"select count(*)::int n from coach_private.configuration")).n,0);
   assert.deepEqual(await snapshot(db),before);
   assert.deepEqual((await row(db,"select substring(v from 24)::jsonb v from pg_db_role_setting s cross join lateral unnest(s.setconfig) v where s.setdatabase=(select oid from pg_database where datname=current_database()) and s.setrole=0 and split_part(v,'=',1)='vocabulary.coach_route'")).v,saved);
  });
 }
 await assert.rejects(db.query("select coach_private.import_local_v2($1,$2,'http://127.0.0.1:54321',$3)",[learnerA,target,{...snap,configuration:{...saved,daily_request_limit:38}}]),/Verified local v2 snapshot required/);
 assert.equal((await row(db,"select count(*)::int n from coach_private.configuration")).n,0);assert.deepEqual(await snapshot(db),before);
 await t.test("version 2 imports successfully and stays disabled",async()=>{
  await db.query("select coach_private.import_local_v2($1,$2,'http://127.0.0.1:54321',$3)",[learnerA,target,snap]);
 });
 const c=await row(db,"select * from coach_private.configuration");assert.deepEqual(c.route,saved.route);assert.equal(c.revision,saved.revision);assert.equal(c.daily_request_limit,37);assert.equal(c.privacy_acknowledged_at,null);assert.equal(c.emergency_disabled,true);assert.equal(c.live_approved,false);
 assert.deepEqual(await snapshot(db),before);assert.deepEqual((await row(db,"select coach_private.policy() p")).p,{});
 await assert.rejects(db.query("select coach_private.import_local_v2($1,$2,'http://127.0.0.1:54321',$3)",[learnerA,target,snap]),e=>e.code==="23505");assert.deepEqual(await snapshot(db),before);
 assert.equal(Number((await row(db,"select reserved_cost from coach_calls where id=$1",[historical.id])).reserved_cost),0.4);
 await finish(db,pending,null,"configuration_missing");await db.query("reset role");await assert.rejects(db.query("update coach_calls set score=0 where id=$1",[accepted.call_id]),/immutable/);
});
test("dispatch authorization is one-time, terminally immutable, and valid responses persist after disable",async t=>{
 const db=new PGlite();t.after(()=>db.close());await db.exec(identitySchema);await db.exec(await migrationSql());const f=await fixture(db,2);
 const wf=await open(db,f.words[0].id),c=await claim(db,wf);const dispatch=()=>db.query("select coach_dispatch_check($1,$2,$3,$4) r",[learnerA,target,c.call_id,c.lease_token]);
 assert.equal((await dispatch()).rows[0].r.allowed,true);assert.equal((await dispatch()).rows[0].r.allowed,false);
 await db.query("select coach_emergency_disable($1,$2)",[learnerA,target]);await finish(db,c,{score:2,reason:"Authorized bounded response",hints:[],issues:[]});
 await db.query("reset role");await assert.rejects(db.query("update coach_calls set dispatched_at=null where id=$1",[c.call_id]),/immutable/);
 assert.equal((await claim(db,await open(db,f.words[1].id))).status,"configuration_missing");
});
