import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { identitySchema, migrationSql, identity, learnerA, learnerB, word, session, save, close } from "./helpers/database.mjs";
import { coachContract } from "./helpers/coach.mjs";

test("Slice 03 coach database contracts in disposable in-memory PostgreSQL",async t=>{
  const db=new PGlite(); t.after(()=>db.close());
  await db.exec(identitySchema); await db.exec(await migrationSql());
  await coachContract(t,db);
});

test("Slice 03 upgrade preserves all Slice 01/02 evidence, historical copy annotation and cascade cleanup",async t=>{
  const db=new PGlite(); t.after(()=>db.close());
  await db.exec(identitySchema);
  for(const name of ["20261114000100_vertical_slice_01.sql","20261114000200_vertical_slice_02.sql"]) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${name}`,import.meta.url),"utf8"));
  }
  await db.query("insert into auth.users values($1),($2)",[learnerA,learnerB]);
  await identity(db,learnerA);
  const date=(await db.query("select (learner_today('UTC')-7)::text d")).rows[0].d;
  const sid=(await db.query("select start_study_session($1,true) id",[date])).rows[0].id;
  const w={...word(),learn_date:date,first_sentence:"Synthetic historical analysis preserves my original thinking."};
  await save(db,sid,0,w); await close(db,await session(db,sid));
  const review=(await db.query("select start_practice_session('review','UTC',false) id")).rows[0].id;
  let productionId;
  for(const o of (await db.query("select checkpoint,due_date::text d from review_obligations where due_date<=learner_today('UTC') order by due_date")).rows) {
    const aid=randomUUID();
    await db.query("select record_review($1,$2,$3,$4,$5,'forgot',$6,'UTC','[]')",[aid,review,(await session(db,review)).version,w.id,o.d,o.checkpoint===7?w.first_sentence:null]);
    if(o.checkpoint===7) productionId=aid;
    await db.query("select reveal_review_answer($1)",[aid]);
    await db.query("select finish_review_feedback($1,$2,$3,null,true,'UTC')",[aid,review,(await session(db,review)).version]);
  }
  await db.query("select complete_practice_session($1,$2,'[]')",[review,(await session(db,review)).version]);
  await db.query("select start_practice_session('MVD','UTC',false)");
  await identity(db,learnerB);
  const mvd=(await db.query("select start_practice_session('MVD','UTC',false) id")).rows[0].id;
  const today=(await db.query("select learner_today('UTC')::text d")).rows[0].d;
  await save(db,mvd,0,{...word("approach"),learn_date:today});
  await db.query("select complete_practice_session($1,$2,'[]')",[mvd,(await session(db,mvd)).version]);
  await db.query("reset role");
  const tables=["words","study_sessions","review_obligations","review_attempts","review_productions","review_reveals","review_feedback"];
  async function snapshot() {
    const output={};
    for(const table of tables) output[table]=(await db.query(`select (to_jsonb(t)-array['completion_date','completion_timezone']) v from public.${table} t order by to_jsonb(t)::text`)).rows;
    return output;
  }
  const releaseBefore=(await db.query(await readFile("supabase/verification/slice03_legacy_snapshot.sql","utf8"))).rows;
  const before=await snapshot();
  await db.exec(await readFile(new URL("../supabase/migrations/20261120000100_vertical_slice_03_persistence.sql",import.meta.url),"utf8"));
  assert.deepEqual(await snapshot(),before);
  for(const table of ["coach_workflows","coach_calls","day0_recalls","production_checks"]) assert.equal((await db.query(`select count(*)::int n from ${table}`)).rows[0].n,0);
  await identity(db,"","service_role");
  await db.query("select annotate_production($1,$2)",[learnerA,productionId]);
  await db.query("select annotate_production($1,$2)",[learnerA,productionId]);
  await db.query("reset role");
  assert.equal((await db.query("select classification from production_checks")).rows[0].classification,"exact");
  assert.deepEqual(await snapshot(),before);
  // Exercise deferred accepted-call links during administrative Auth cleanup.
  await identity(db,"","service_role");
  const wf=(await db.query("select coach_open($1,'day7',$2) id",[learnerA,productionId])).rows[0].id;
  await db.query("reset role");
  const {policy,claim,finish}=await import("./helpers/coach.mjs");
  await policy(db); const c=await claim(db,wf);
  await finish(db,c,{score:1,reason:"Synthetic historical evaluation",hints:[],issues:[]});
  await db.query("reset role");
  await db.exec(await readFile("supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql","utf8"));
  const coachBefore=(await db.query(await readFile("supabase/verification/slice03_coach_snapshot.sql","utf8"))).rows;
  await db.exec(await readFile("supabase/migrations/20261127000100_slice03_hosted_configuration.sql","utf8"));
  assert.deepEqual((await db.query(await readFile("supabase/verification/slice03_legacy_snapshot.sql","utf8"))).rows,releaseBefore);
  assert.deepEqual((await db.query(await readFile("supabase/verification/slice03_coach_snapshot.sql","utf8"))).rows,coachBefore);
  await db.query("reset role"); await db.query("delete from auth.users where id=$1",[learnerA]);
  for(const table of ["coach_workflows","coach_calls","production_checks"]) assert.equal((await db.query(`select count(*)::int n from ${table}`)).rows[0].n,0);
});
