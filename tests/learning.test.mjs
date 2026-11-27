import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { identitySchema, migrationSql, identity, learnerA, learnerB, word, session } from "./helpers/database.mjs";
import { policy, row, feedbackWord, recall } from "./helpers/coach.mjs";
import { learningStep, pendingLearning, removeConsumedWord, validLearningDraft } from "../src/features/learning/workflow.ts";

test("bounded learner drafts reject malformed known fields and retain unrelated recovery keys", () => {
  assert.equal(validLearningDraft({ connected_paragraph: "x".repeat(5000), recovery: { retained: true }, end_step: "recall" }), true);
  for (const value of [null, [], { connected_paragraph: "x".repeat(5001) }, { second_sentence: {} }, { second_sentence: "x".repeat(5001) }, { end_step: "complete" }, { focus_word: "another-owner" }]) assert.equal(validLearningDraft(value), false);
});

test("wizard hints cannot skip unfinished feedback, acquisition or immutable quick-recall evidence", () => {
  const w = { id: randomUUID(), target: "analysis", feedback: "awaiting_choice", recall: null };
  assert.equal(learningStep([w], 1, { end_step: "summary" }).step, "coach");
  w.feedback = "feedback_complete";
  assert.equal(learningStep([w], 2, { end_step: "summary" }).step, "acquire");
  assert.equal(learningStep([w], 1, {}).step, "paragraph");
  assert.equal(learningStep([w], 1, { end_step: "summary" }).step, "recall");
  w.recall = { acknowledged_at: "2026-11-21T12:00:00Z" };
  assert.equal(learningStep([w], 1, { end_step: "recall" }).step, "summary");
  assert.equal(learningStep([w], 1, { focus_word: w.id }).step, "coach", "Explicit continuation keeps a revealed correction visible");
  assert.deepEqual(pendingLearning([w], 1), []);
});

test("consumed local word recovery retains unrelated authoritative cloud draft fields", () => {
  const id = randomUUID(); const draft = { ...word(), id, stage: "sentence", learning: { connected_paragraph: "Keep me", end_step: "recall" },
    review: { id: randomUUID(), key: "review", sentence: "Keep this candidate" }, wizard: { old: true }, recovery: { kept: true } };
  const result = removeConsumedWord(draft, [id]);
  assert.deepEqual(Object.keys(result).sort(), ["learning", "recovery", "review", "wizard"]);
  for (const key of Object.keys(result)) assert.deepEqual(result[key], draft[key]);
  assert.deepEqual(removeConsumedWord(draft, []), draft);
});

test("regular learning acquisition, all completion gates and closed paragraph history use the accepted SQL", async t => {
  const db = new PGlite(); t.after(() => db.close());
  await db.exec(identitySchema); await db.exec(await migrationSql());
  for (const count of [1, 2, 3]) await t.test(`${count} selected words complete with plan two and optional paragraph ${count === 2 ? "entered" : "absent"}`, async () => {
    await db.query("reset role"); await db.query("truncate auth.users cascade");
    await db.query("insert into auth.users values($1),($2)", [learnerA, learnerB]); await policy(db);
    await identity(db, learnerA);
    const today = (await row(db, "select learner_today('UTC')::text d")).d;
    const sid = (await row(db, "select start_study_session($1,true) id", [today])).id;
    const paragraph = count === 2 ? "My own optional connected paragraph.\nPreserve this." : undefined;
    const metadata = { learning: { ...(paragraph ? { connected_paragraph: paragraph } : {}), end_step: "summary" }, recovery: { preserved: true } };
    await db.query("update study_sessions set chosen_words=$1,draft=$2 where id=$3", [count, metadata, sid]);
    const words = [];
    for (let i = 0; i < count; i++) {
      const w = { ...word(`wizard-${i}`), learn_date: today }; words.push(w);
      await db.query("update study_sessions set draft=draft||$1::jsonb where id=$2", [{ ...w, stage: "sentence" }, sid]);
      const s = await session(db, sid);
      await db.query("select save_learning_word($1,$2,$3,'[]','UTC',true)", [sid, s.version, w]);
      assert.equal((await session(db, sid)).draft.recovery.preserved, true);
    }
    const finish = async () => db.query("select complete_learning_session($1,$2,'[]','UTC')", [sid, (await session(db, sid)).version]);
    assert.equal((await row(db, "select session_has_completion_evidence($1) q", [sid])).q, false);
    await assert.rejects(finish(), e => e.code === "23514");
    await assert.rejects(recall(db, sid, words[0].id), e => e.code === "23514");
    for (const w of words) await feedbackWord(db, w);
    const sourceBefore = (await db.query("select id,first_sentence,learn_date from words order by id")).rows;
    for (let i = 0; i < words.length; i++) {
      const w = words[i], first = i % 2 ? "forgot" : "remembered";
      await assert.rejects(recall(db, sid, w.id, "reveal", null), e => e.code === "23514");
      await recall(db, sid, w.id, "recall", first);
      const attempted = await row(db, "select * from day0_recalls where word_id=$1", [w.id]);
      await recall(db, sid, w.id, "recall", first);
      await assert.rejects(recall(db, sid, w.id, "recall", first === "forgot" ? "remembered" : "forgot"), e => e.code === "23514");
      await assert.rejects(recall(db, sid, w.id, "acknowledge", null), e => e.code === "23514");
      await recall(db, sid, w.id, "reveal", null);
      await assert.rejects(finish(), e => e.code === "23514");
      await recall(db, sid, w.id, "acknowledge", null);
      assert.equal((await row(db, "select attempted_at::text t from day0_recalls where word_id=$1", [w.id])).t, (await row(db, "select $1::timestamptz::text t", [attempted.attempted_at])).t);
    }
    assert.equal((await row(db, "select session_has_completion_evidence($1) q", [sid])).q, true);
    const before = await session(db, sid); await finish(); await finish();
    const closed = await session(db, sid);
    assert.equal(closed.status, "completed"); assert.equal(closed.planned_words, 2); assert.equal(closed.chosen_words, count);
    assert.equal(closed.draft.learning.connected_paragraph, paragraph);
    assert.equal(String(closed.local_date), String(before.local_date));
    assert.deepEqual((await db.query("select id,first_sentence,learn_date from words order by id")).rows, sourceBefore);
    assert.equal((await row(db, "select count(*)::int n from review_attempts")).n, 0);
    assert.equal((await row(db, "select count(*)::int n from review_obligations")).n, count * 5);
    assert.equal((await row(db, "select count(*)::int n from review_obligations where kind='remedial'")).n, 0);
    await assert.rejects(db.query("update study_sessions set draft='{}' where id=$1", [sid]), e => e.code === "55000");
    await identity(db, learnerB); await assert.rejects(db.query("select day0_practice($1,0,$2,'recall','remembered','UTC')", [sid, words[0].id]), e => e.code === "42501");
  });
});
