import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { identitySchema, identity, learnerA, learnerB, session, close, word, save } from "./helpers/database.mjs";
import { localDate } from "../src/lib/model.ts";
import { feedbackWord, mockPolicy } from "./helpers/coach.mjs";

const migration = new URL("../supabase/migrations/20261203000100_slice04_progress.sql", import.meta.url);
async function beforeSlice04(db) {
  await db.exec(identitySchema);
  const root = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(root)).filter(f => f.endsWith(".sql") && f < "20261203").sort()) await db.exec(await readFile(new URL(file, root), "utf8"));
  await db.query("insert into auth.users values($1),($2)", [learnerA, learnerB]);
  await db.query("select coach_private.provision_configuration($1,$2,'disposable','http://127.0.0.1:55321',$3,'mock_v1')", [learnerA, randomUUID(), `coach_m4_${"0".repeat(32)}`]);
}

test("Slice 04 fresh/upgrade persistence, RLS, immutable history and effective defaults", async t => {
  const db = new PGlite(); t.after(() => db.close());
  await beforeSlice04(db);
  await identity(db, learnerA);
  const old = (await db.query("select start_study_session(learner_today('UTC'),true) id")).rows[0].id;
  const oldWord = { ...word("old-evidence"), learn_date: localDate(new Date(), "UTC") };
  await save(db, old, (await session(db, old)).version, oldWord);
  await close(db, await session(db, old));
  await db.exec("reset role");
  await db.query("update coach_private.configuration set mock_enabled=true,mock_policy=$1::jsonb where owner_id=$2", [JSON.stringify(mockPolicy), learnerA]);
  await feedbackWord(db, oldWord);
  const acceptedBefore = (await db.query("select md5(coalesce((select jsonb_agg(to_jsonb(c) order by id)::text from coach_results c),'')) calls, md5(coalesce((select jsonb_agg(to_jsonb(f) order by id)::text from coach_workflows f),'')) workflows")).rows[0];
  const originalSession = await session(db, old);
  const originalWord = (await db.query("select to_jsonb(w) v from words w where id=$1", [oldWord.id])).rows[0].v;
  await db.exec("reset role"); await db.exec(await readFile(migration, "utf8"));

  await t.test("upgrade preserves original evidence, schedules and historical plans; flag stays disabled", async () => {
    await identity(db, learnerA);
    assert.deepEqual(await session(db, old), originalSession);
    const w = (await db.query("select to_jsonb(w)-'activity_date'-'activity_timezone' v,activity_date,activity_timezone from words w where id=$1", [oldWord.id])).rows[0];
    assert.deepEqual(w.v, originalWord); assert.equal(w.activity_date, null); assert.equal(w.activity_timezone, null);
    const acceptedAfter = (await db.query("select md5(coalesce((select jsonb_agg(to_jsonb(c) order by id)::text from coach_results c),'')) calls, md5(coalesce((select jsonb_agg(to_jsonb(f) order by id)::text from coach_workflows f),'')) workflows")).rows[0];
    assert.deepEqual(acceptedAfter, acceptedBefore);
    assert.equal((await db.query("select count(*)::int n from review_obligations")).rows[0].n, 5);
    assert.equal((await db.query("select learning_pilot_start_available() ok")).rows[0].ok, false);
    await assert.rejects(db.query("select start_learning_pilot('Africa/Cairo')"), e => e.code === "42501");
  });
  await t.test("anonymous/other-owner/service cannot read or mutate another pilot or its operational flag", async () => {
    for (const role of ["anon", "authenticated", "service_role"]) {
      await identity(db, learnerB, role);
      await assert.rejects(db.query("update coach_private.configuration set pilot_activation_enabled=true"), e => e.code === "42501");
      await assert.rejects(db.query("insert into learning_pilots(user_id) values($1)", [learnerA]), e => e.code === "42501");
      if (role !== "authenticated") await assert.rejects(db.query("select start_learning_pilot('UTC')"), e => e.code === "42501");
    }
  });
  let pilot;
  await t.test("explicit enable then start stores 14 local dates and pinned midnight cutoff; duplicate rejected", async () => {
    await db.exec("reset role"); await db.query("update coach_private.configuration set pilot_activation_enabled=true where owner_id=$1", [learnerA]);
    await identity(db, learnerA);
    await assert.rejects(db.query("select start_learning_pilot(null)"));
    await assert.rejects(db.query("select start_learning_pilot('invalid/timezone')"));
    await db.query("select start_learning_pilot('Africa/Cairo')");
    pilot = (await db.query("select *, end_date-start_date days, (cutoff_at at time zone reporting_timezone)::time cutoff_time from learning_pilots")).rows[0];
    assert.equal(pilot.days, 13); assert.equal(pilot.cutoff_time, "00:00:00");
    assert.equal(pilot.start_date.toISOString().slice(0,10), localDate(new Date(pilot.started_at), "Africa/Cairo"));
    await assert.rejects(db.query("select start_learning_pilot('America/Los_Angeles')"), e => e.code === "23505");
    await assert.rejects(db.query("select decide_learning_plan('adopt','UTC',true,true)"), e => e.code === "23514");
    assert.equal((await db.query("select count(*)::int n from study_sessions")).rows[0].n, 1);
    await identity(db, learnerB); assert.equal((await db.query("select * from learning_pilots")).rows.length, 0);
    await assert.rejects(db.query("select decide_learning_plan('stay','UTC',false,false)"), e => e.code === "42501");
  });
  await t.test("dated saves capture DB-derived local activity while preserving original learning dates", async () => {
    await identity(db, learnerA);
    const id = (await db.query("select start_study_session(learner_today('UTC'),true) id")).rows[0].id;
    const w = { ...word("dated-evidence"), learn_date: "2026-11-15" };
    await db.query("select save_dated_session_word($1,$2,$3::jsonb,'[]','America/Los_Angeles')", [id, (await session(db, id)).version, JSON.stringify(w)]);
    const result = (await db.query("select learn_date::text,activity_date::text,activity_timezone from words where id=$1", [w.id])).rows[0];
    assert.equal(result.learn_date, w.learn_date); assert.equal(result.activity_date, localDate(new Date(), "America/Los_Angeles")); assert.equal(result.activity_timezone, "America/Los_Angeles");
    await close(db, await session(db, id));
  });
  // Only the disposable administrator seeds an ended pilot, representing time
  // passage without changing production clocks or allowing browser backdating.
  await t.test("explicit adoption is persisted/idempotent, next-day effective and conflict-safe", async () => {
    await db.exec("reset role; alter table learning_pilots disable trigger pilot_immutable;");
    await db.query("update learning_pilots set started_at=clock_timestamp()-interval '20 days',start_date=current_date-20,end_date=current_date-7,cutoff_at=(current_date-6)::timestamptz where user_id=$1", [learnerA]);
    await db.exec("alter table learning_pilots enable trigger pilot_immutable");
    await identity(db, learnerA);
    for (const args of [[null, true, true], ["adopt", null, true], ["stay", true, null]]) await assert.rejects(db.query("select decide_learning_plan($1,'UTC',$2,$3)", args), e => e.code === "23514");
    await assert.rejects(db.query("select decide_learning_plan('adopt','UTC',false,true)"), e => e.code === "23514");
    await db.query("select decide_learning_plan('adopt','UTC',true,true)");
    await db.query("select decide_learning_plan('adopt','UTC',true,true)");
    const chosen = (await db.query("select * from learning_pilots")).rows[0];
    assert.equal(chosen.previous_words, 2); assert.equal(chosen.next_words, 3); assert.equal(chosen.decision, "adopt");
    assert.equal((await db.query("select effective_learning_words(learner_today('UTC')) n")).rows[0].n, 2);
    assert.equal((await db.query("select effective_learning_words(learner_today('UTC')+1) n")).rows[0].n, 3);
    await assert.rejects(db.query("select decide_learning_plan('stay','UTC',true,true)"), e => e.code === "23514");
    assert.deepEqual((await db.query("select * from learning_pilots")).rows[0], chosen);
    const future = (await db.query("select start_study_session(learner_today('UTC')+1,true) id")).rows[0].id;
    assert.equal((await session(db, future)).planned_words, 3); assert.equal((await session(db, future)).chosen_words, 3);
    await assert.rejects(db.query("update study_sessions set planned_words=2 where id=$1", [future]), e => e.code === "23514");
    assert.deepEqual(await session(db, old), originalSession);
    assert.equal((await db.query("select count(*)::int n from review_obligations where word_id=$1", [oldWord.id])).rows[0].n, 5);
  });
});

test("pinned local 14-day boundaries follow DST calendar days, not 336-hour arithmetic", async t => {
  const db = new PGlite(); t.after(() => db.close());
  const r = (await db.query(`select ('2027-03-07'::date+13)::text spring_end,
    (('2027-03-07'::date+14)::timestamp at time zone 'America/Los_Angeles') spring_cutoff,
    (('2027-10-31'::date+14)::timestamp at time zone 'America/Los_Angeles') autumn_cutoff`)).rows[0];
  assert.equal(r.spring_end, "2027-03-20"); assert.equal(r.spring_cutoff.toISOString(), "2027-03-21T07:00:00.000Z"); assert.equal(r.autumn_cutoff.toISOString(), "2027-11-14T08:00:00.000Z");
});

test("Stay at 2 records a decision without advancing quantities", async t => {
  const db = new PGlite(); t.after(() => db.close()); await beforeSlice04(db); await db.exec(await readFile(migration,"utf8"));
  await db.query("insert into learning_pilots(user_id,started_at,start_date,reporting_timezone,end_date,cutoff_at) values($1,clock_timestamp()-interval '20 days',current_date-20,'UTC',current_date-7,(current_date-6)::timestamptz)",[learnerA]);
  await identity(db,learnerA); await db.query("select decide_learning_plan('stay','Africa/Cairo',false,false)");
  const r=(await db.query("select decision,previous_words,next_words,effective_date=decision_date+1 correct_date from learning_pilots")).rows[0];
  assert.deepEqual(r,{decision:"stay",previous_words:2,next_words:2,correct_date:true});
  assert.equal((await db.query("select effective_learning_words(learner_today('Africa/Cairo')+1) n")).rows[0].n,2);
});

test("fresh full installation leaves all pilot controls disabled and grants no new public writes", async t => {
  const db = new PGlite(); t.after(() => db.close()); await beforeSlice04(db); await db.exec(await readFile(migration, "utf8"));
  const result = await db.query("select pilot_activation_enabled from coach_private.configuration"); assert.equal(result.rows[0].pilot_activation_enabled, false);
  await identity(db, learnerA);
  assert.equal((await db.query("select * from learning_pilots")).rows.length, 0);
  await assert.rejects(db.query("update learning_pilots set decision='adopt'"), e => e.code === "42501");
});
