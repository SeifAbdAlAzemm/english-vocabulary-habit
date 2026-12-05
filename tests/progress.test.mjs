import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { calculateProgress, currentStreak, recommendPlan, addDays } from "../src/features/progress/calculate.ts";
import { loadProgressEvidence, loadPilotState } from "../src/features/progress/repository.ts";

const at = date => `${date}T12:00:00Z`;
const window = { throughDate: "2026-11-28", before: "2026-11-29T00:00:00Z", fromDate: "2026-11-15", sessionsStartedAtOrAfter: at("2026-11-15") };
const empty = () => ({ words: [], sessions: [], obligations: [], attempts: [], productions: [], feedback: [], reveals: [], recalls: [], workflows: [], assessments: [] });
function session(id, patch = {}) { return { id, local_date: "2026-11-15", created_at: at("2026-11-15"), session_type: "learning", status: "draft", planned_words: 2, chosen_words: 3, intervals: [], closed_at: null, mvd_path: null, mvd_targets: [], ...patch }; }
function word(id, patch = {}) { return { id, session_id: "s", learn_date: "2026-11-15", created_at: at("2026-11-15"), activity_date: "2026-11-15", ...patch }; }
function obligation(id, checkpoint = 7, patch = {}) { return { id, word_id: id, kind: "milestone", checkpoint, due_date: "2026-11-22", created_at: at("2026-11-15"), ...patch }; }
function checked(e, id, patch = {}) {
  const a = { id: `a-${id}`, word_id: id, session_id: "s", scheduled_date: "2026-11-22", actual_date: "2026-11-22", attempted_at: at("2026-11-22"), recall: "remembered", requires_sentence: false, ...patch };
  e.attempts.push(a); e.reveals.push({ attempt_id: a.id, revealed_at: at(a.actual_date) });
  e.feedback.push({ attempt_id: a.id, session_id: a.session_id, acknowledged_at: at(a.actual_date), actual_date: a.actual_date });
  return a;
}
function assessment(e, a, score, patch = {}) {
  e.productions.push({ attempt_id: a.id, created_at: a.attempted_at });
  const f = { id: `f-${a.id}`, purpose: "day7", day7_attempt_id: a.id, day0_word_id: null, evaluation_call_id: `c-${a.id}`, chosen_at: null, choice_date: null, correction_revealed_at: null, reveal_date: null };
  e.workflows.push(f);
  e.assessments.push({ id: f.evaluation_call_id, workflow_id: f.id, stage: "evaluate", status: "accepted", finished_at: a.attempted_at, score, mode: "live", provider: "synthetic-A", model: "synthetic-model", prompt_version: "p1", rubric_version: "r1", schema_version: "s1", ...patch });
}

test("empty denominators are N/A, including separate time categories and Day 0", () => {
  const r = calculateProgress(empty(), window);
  for (const value of [r.retention1, r.retention7, r.production7, r.reviews, r.day0.recall, r.day0.production]) assert.equal(value.percent, null);
  assert.deepEqual(r.time.map(t => [t.sessions, t.averageMinutes]), [[0, null], [0, null], [0, null]]);
  assert.equal(r.activity.days, 0);
});

test("coverage includes unique words in incomplete sessions, distinct from selected and planned", () => {
  const e = empty(); e.sessions.push(session("s")); e.words.push(word("x"), word("x"), word("y", { learn_date: "2026-11-16", activity_date: "2026-11-16" }));
  const r = calculateProgress(e, { throughDate: window.throughDate, before: window.before });
  assert.equal(r.coverage.words, 2);
  assert.deepEqual(r.quantities[0], { id: "s", date: "2026-11-15", type: "learning", status: "draft", planned: 2, selected: 3, actual: 2 });
  assert.equal(r.time[0].sessions, 0); assert.equal(r.activity.days, 2);
});

test("hand-counted +1 and +7 first recalls, shared remedial and duplicate rows", () => {
  const e = empty(); e.obligations.push(obligation("one", 1), obligation("two", 1), obligation("three"), obligation("four"), obligation("five"), obligation("future", 1, { due_date: "2026-11-30" }));
  checked(e, "one"); checked(e, "two", { recall: "forgot", actual_date: "2026-11-24" }); checked(e, "three"); checked(e, "four");
  e.obligations.push({ ...e.obligations[2] }, obligation("remedial", null, { word_id: "three", kind: "remedial" }));
  const extra = checked(e, "extra", { scheduled_date: null });
  assessment(e, extra, 2); // Extra production never becomes checkpoint 7.
  const r = calculateProgress(e, window);
  assert.deepEqual(r.retention1, { numerator: 1, denominator: 2, percent: 50, due: 2, completed: 2, late: 1 });
  assert.equal(r.retention7.numerator, 2); assert.equal(r.retention7.denominator, 2); assert.equal(r.retention7.due, 3);
  assert.equal(r.reviews.numerator, 4); assert.equal(r.reviews.denominator, 5); assert.equal(r.reviews.percent, 80); assert.equal(r.reviews.outstanding, 1);
  assert.equal(r.production7.percent, null);
});

test("unchecked recalls and missing required production do not complete milestone tests", () => {
  const e = empty(); e.obligations.push(obligation("x", 1), obligation("y"));
  checked(e, "x"); e.reveals = []; checked(e, "y", { requires_sentence: true });
  const r = calculateProgress(e, window);
  assert.equal(r.retention1.denominator, 0); assert.equal(r.retention7.denominator, 0); assert.equal(r.reviews.outstanding, 2); assert.equal(r.production7.missing, 2 - 1);
});

test("production distinguishes zero, unscored, missing, pending completion, mock and mixed models", () => {
  const e = empty();
  for (const id of ["two", "zero", "one", "unscored", "missing", "mock", "unchecked"]) e.obligations.push(obligation(id));
  assessment(e, checked(e, "two"), 2);
  assessment(e, checked(e, "zero"), 0, { provider: "synthetic-B", model: "other" });
  assessment(e, checked(e, "one"), 1);
  const unscored = checked(e, "unscored"); e.productions.push({ attempt_id: unscored.id, created_at: unscored.attempted_at });
  assessment(e, checked(e, "mock"), 2, { mode: "mock" });
  assessment(e, checked(e, "unchecked"), 2); e.feedback = e.feedback.filter(f => f.attempt_id !== "a-unchecked");
  const r = calculateProgress(e, window).production7;
  assert.equal(r.numerator, 1); assert.equal(r.denominator, 3); assert.ok(Math.abs(r.percent - 100 / 3) < 1e-10);
  assert.equal(r.otherScored, 2); assert.equal(r.unscored, 1); assert.equal(r.missing, 1); assert.equal(r.mock, 1); assert.equal(r.awaitingCompletion, 1); assert.equal(r.provenance.length, 2);
});

test("only accepted pointer can contribute; unknown provenance is explicit; no retroactive regrading", () => {
  const e = empty(); e.obligations.push(obligation("x")); assessment(e, checked(e, "x"), 0, { model: "", provider: "", prompt_version: "" });
  e.assessments.push({ ...e.assessments[0], id: "replacement", score: 2 });
  const r = calculateProgress(e, window).production7;
  assert.equal(r.numerator, 0); assert.equal(r.denominator, 1); assert.equal(r.provenance[0].model, "unknown");
});

test("fixed cutoff survives later completions and assessments; ongoing progresses independently", () => {
  const e = empty(); e.obligations.push(obligation("late-check"), obligation("late-score"));
  assessment(e, checked(e, "late-check", { actual_date: "2026-11-29" }), 2);
  assessment(e, checked(e, "late-score"), 2, { finished_at: at("2026-11-29") });
  const fixed = calculateProgress(e, window);
  assert.equal(fixed.reviews.completed, 1); assert.equal(fixed.reviews.outstanding, 1); assert.equal(fixed.production7.denominator, 0); assert.equal(fixed.production7.unscored, 1);
  const ongoing = calculateProgress(e, { throughDate: "2026-12-01", before: at("2026-12-02") });
  assert.equal(ongoing.reviews.completed, 2); assert.equal(ongoing.reviews.late, 1); assert.equal(ongoing.production7.denominator, 2);
  assert.deepEqual(calculateProgress(e, window), fixed);
});

test("time uses full saved active intervals of completed in-window sessions, separately by type", () => {
  const e = empty();
  e.sessions.push(session("a", { status: "completed", closed_at: at("2026-11-17"), intervals: [{ start: 0, end: 60000 }, { start: 180000, end: 300000 }] }), session("b", { status: "completed", closed_at: at("2026-11-18"), intervals: [{ start: 0, end: 60000 }] }), session("c", { session_type: "review", status: "completed", closed_at: at("2026-11-18"), intervals: [{ start: 0, end: 300000 }] }), session("m", { session_type: "MVD", status: "completed", closed_at: at("2026-11-19"), intervals: [{ start: 0, end: 120000 }] }), session("draft", { intervals: [{ start: 0, end: 900000 }] }), session("old", { created_at: at("2026-11-14"), status: "completed", closed_at: at("2026-11-18"), intervals: [{ start: 0, end: 900000 }] }), session("after", { status: "completed", closed_at: at("2026-11-29"), intervals: [{ start: 0, end: 900000 }] }));
  const r = calculateProgress(e, window);
  assert.deepEqual(r.time.map(t => [t.type, t.sessions, t.minutes, t.averageMinutes]), [["learning", 2, 4, 2], ["review", 1, 5, 5], ["MVD", 1, 2, 2]]);
  assert.equal(calculateProgress(e, { throughDate: "2026-12-01", before: at("2026-12-02") }).time[0].sessions, 4);
});

test("active dates deduplicate sessions; cross-midnight choices and checks count; callbacks/Finish do not", () => {
  const e = empty(); e.sessions.push(session("s"), session("other"));
  e.words.push(word("x"), word("y", { session_id: "other" }), word("undated", { activity_date: null }));
  e.workflows.push({ id: "f", purpose: "day0", day0_word_id: "x", chosen_at: at("2026-11-16"), choice_date: "2026-11-16", correction_revealed_at: null, reveal_date: null });
  e.recalls.push({ word_id: "x", recall: "remembered", attempted_at: at("2026-11-17"), acknowledged_at: at("2026-11-17"), acknowledgment_date: "2026-11-17", timing_class: "delayed_session_practice" });
  const r = calculateProgress(e, window);
  assert.deepEqual(r.activity.dates, ["2026-11-15", "2026-11-16", "2026-11-17"]); assert.equal(r.activity.undatedLearning, 1); assert.equal(r.day0.delayedPractice, 1); assert.equal(r.day0.recall.percent, null);
  e.sessions.push(session("finish", { status: "completed", closed_at: at("2026-11-18") }));
  assert.deepEqual(calculateProgress(e, window).activity, r.activity);
});

test("partial MVD confers no day; full due, extra and learn predicates use their original qualifying dates", () => {
  const e = empty(); e.sessions.push(session("m", { session_type: "MVD", mvd_path: "due", mvd_targets: ["x", "y"], local_date: "2026-11-22" }));
  checked(e, "x", { session_id: "m" }); assert.equal(calculateProgress(e, window).activity.days, 0);
  checked(e, "y", { session_id: "m" }); assert.deepEqual(calculateProgress(e, window).activity.dates, ["2026-11-22"]);
  const learn = empty(); learn.sessions.push(session("m", { session_type: "MVD", mvd_path: "learn" })); learn.words.push(word("z", { session_id: "m", activity_date: null }));
  assert.deepEqual(calculateProgress(learn, window).activity.dates, ["2026-11-15"]);
  const extra = empty(); extra.sessions.push(session("m", { session_type: "MVD", mvd_path: "extra", local_date: "2026-11-22", mvd_targets: ["x"] }));
  const a = checked(extra, "x", { session_id: "m", scheduled_date: null }); assert.equal(calculateProgress(extra, window).activity.days, 0);
  extra.productions.push({ attempt_id: a.id, created_at: a.attempted_at }); assert.equal(calculateProgress(extra, window).activity.days, 1);
});

test("streak anchors today or yesterday, resets after a missed full day and crosses month/year boundaries", () => {
  assert.equal(currentStreak(["2026-12-31", "2027-01-01"], "2027-01-01"), 2);
  assert.equal(currentStreak(["2026-12-31", "2027-01-01"], "2027-01-02"), 2);
  assert.equal(currentStreak(["2026-12-31", "2027-01-01"], "2027-01-03"), 0);
  assert.equal(addDays("2028-02-28", 2), "2028-03-01");
});

test("recommendation gives uncertainty precedence, tests exact guidelines and never invents minimum samples", () => {
  const r = calculateProgress(empty(), window);
  assert.equal(recommendPlan(r, true, true), "review");
  Object.assign(r, { retention7: { percent: 80 }, production7: { percent: 70 }, reviews: { percent: 80 }, activity: { days: 12 } });
  assert.equal(recommendPlan(r, true, true), "consider3"); assert.equal(recommendPlan(r, false, true), "stay"); assert.equal(recommendPlan(r, null, true), "review");
  r.retention7.percent = 79.99; assert.equal(recommendPlan(r, true, true), "stay"); assert.equal(recommendPlan(r, true, false), "review");
  r.activity.days = 11; r.activity.undatedLearning = 1;
  assert.equal(recommendPlan(r, true, true), "review");
});

test("actual Supabase query boundary is owner-filtered, text-free, flat and paginated", async () => {
  const requests = [];
  const client = createClient("https://fixture.invalid", "synthetic-key", { auth: { persistSession: false }, global: { fetch: async (url, options) => {
    const u = new URL(url); requests.push(u); assert.equal(options?.method ?? "GET", "GET");
    assert.equal(u.searchParams.get("user_id"), "eq.owner-A"); assert.ok(!u.searchParams.get("select").includes("("));
    if (u.pathname.endsWith("/words") && u.searchParams.get("offset") === "0") return Response.json(Array.from({ length: 500 }, (_, i) => word(`w${i}`)));
    if (u.pathname.endsWith("/words")) return Response.json([word("last")]);
    return Response.json([]);
  } } });
  const e = await loadProgressEvidence(client, "owner-A", true); assert.equal(e.words.length, 501); assert.equal(requests.length, 11);
  assert.ok(requests.every(u => u.searchParams.get("select").split(",").every(field => !["first_sentence", "meaning", "reason", "lease_token"].includes(field))));
});

test("missing schema enables preview only for missing-relation errors; denied/unavailable reads do not fabricate emptiness", async () => {
  const client = code => createClient("https://fixture.invalid", "synthetic-key", { auth: { persistSession: false }, global: { fetch: async () => Response.json({ code, message: "Synthetic unavailable" }, { status: 400 }) } });
  assert.deepEqual(await loadPilotState(client("PGRST205"), "owner-A"), { schemaAvailable: false, pilot: null, startAvailable: false });
  await assert.rejects(loadPilotState(client("42501"), "owner-A"));
  await assert.rejects(loadProgressEvidence(client("42501"), "owner-A"));
});
