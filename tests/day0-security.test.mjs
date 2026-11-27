import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { identitySchema, identity, learnerA, learnerB } from "./helpers/database.mjs";
import { fixture, open, claim, finish, row } from "./helpers/coach.mjs";

test("Day 0 security upgrade proves and closes the direct/view correction-reveal bypass without rewriting evidence", async t => {
  const db = new PGlite(); t.after(() => db.close());
  await db.exec(identitySchema);
  for (const name of ["20261114000100_vertical_slice_01.sql", "20261114000200_vertical_slice_02.sql", "20261120000100_vertical_slice_03_persistence.sql"])
    await db.exec(await readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8"));
  assert.deepEqual((await row(db, "select coach_private.policy() p")).p, {});
  const f = await fixture(db); const wf = await open(db, f.words[0].id);
  await finish(db, await claim(db, wf), { score: 2, reason: "Synthetic assessment", hints: [], issues: [] });
  await identity(db, learnerA);
  await db.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')", [wf, randomUUID()]);
  const correction = await claim(db, wf, "correct");
  await finish(db, correction, { corrected_version: f.words[0].first_sentence, explanation: "Synthetic hidden explanation" });
  await identity(db, learnerA);
  // Reproduce the accepted migration's actual exposure before installing the correction.
  assert.equal((await row(db, "select corrected_version from coach_calls where id=$1", [correction.call_id])).corrected_version, f.words[0].first_sentence);
  assert.equal((await row(db, "select explanation from coach_results where id=$1", [correction.call_id])).explanation, "Synthetic hidden explanation");
  await db.query("reset role");
  const snapshot = async () => {
    const output = {};
    for (const table of ["words", "study_sessions", "review_obligations", "coach_workflows", "coach_calls"])
      output[table] = (await db.query(`select to_jsonb(t)-'engine_version' v from ${table} t order by t.id`)).rows;
    return output;
  };
  const before = await snapshot();
  await db.exec(await readFile(new URL("../supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql", import.meta.url), "utf8"));
  assert.deepEqual(await snapshot(), before);
  await identity(db, learnerA);
  assert.equal((await db.query("select corrected_version from coach_calls where id=$1", [correction.call_id])).rows.length, 0);
  assert.equal((await db.query("select explanation from coach_results where id=$1", [correction.call_id])).rows.length, 0);
  const state = (await row(db, "select coach_day0_state($1) v", [f.words[0].id])).v;
  assert.equal(state.correction, null); assert.equal(state.transport.status, "accepted");
  assert.ok(state.workflow.correction_call_id); assert.equal(state.evaluation.score, 2);
  assert.ok(!JSON.stringify(state).includes("Synthetic hidden explanation"));
  assert.ok(!JSON.stringify(state).includes("lease_token"));
  await identity(db, learnerB);
  await assert.rejects(db.query("select coach_day0_state($1)", [f.words[0].id]), e => e.code === "42501");
  await identity(db, "", "anon");
  await assert.rejects(db.query("select coach_day0_state($1)", [f.words[0].id]), e => e.code === "42501");
  await identity(db, "", "service_role");
  await assert.rejects(db.query("select coach_day0_state($1)", [f.words[0].id]), e => e.code === "42501");
  await identity(db, learnerA);
  await db.query("select coach_reveal($1,'UTC')", [wf]);
  const revealed = (await row(db, "select coach_day0_state($1) v", [f.words[0].id])).v;
  assert.equal(revealed.correction.explanation, "Synthetic hidden explanation");
  assert.equal((await row(db, "select explanation from coach_results where id=$1", [correction.call_id])).explanation, revealed.correction.explanation);
  await db.query("select coach_reveal($1,'UTC')", [wf]);
  assert.equal((await row(db, "select coach_day0_state($1) v", [f.words[0].id])).v.workflow.correction_revealed_at, revealed.workflow.correction_revealed_at);
});
