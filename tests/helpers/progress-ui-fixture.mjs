import { calculateProgress, addDays } from "../../src/features/progress/calculate.ts";

// In-memory presentation evidence only. No database, provider or pilot action.
const instant = date => `${date}T12:00:00Z`;
const source = () => ({ words: [], sessions: [], obligations: [], attempts: [], productions: [], feedback: [], reveals: [], recalls: [], workflows: [], assessments: [] });
const session = (id, date, status, type, minutes, chosen = 1) => ({ id, local_date: date, created_at: instant(date), session_type: type, status, planned_words: 2, chosen_words: chosen, intervals: [{ start: 0, end: minutes * 60000 }], closed_at: status === "completed" ? instant(addDays(date, 1)) : null, mvd_path: null, mvd_targets: [] });
function checked(e, id, word, due, date, recall, production = false) {
  e.attempts.push({ id, session_id: "draft", word_id: word, scheduled_date: due, actual_date: date, attempted_at: instant(date), recall, requires_sentence: production });
  e.reveals.push({ attempt_id: id, revealed_at: instant(date) });
  e.feedback.push({ attempt_id: id, session_id: "draft", acknowledged_at: instant(date), actual_date: date });
  if (production) e.productions.push({ attempt_id: id, created_at: instant(date) });
}
function scored(e, purpose, id, score, mode = "live", provider = "Synthetic provider A") {
  const workflow = `workflow-${purpose}-${id}`, call = `call-${purpose}-${id}`;
  e.workflows.push({ id: workflow, purpose, day0_word_id: purpose === "day0" ? id : null, day7_attempt_id: purpose === "day7" ? id : null, evaluation_call_id: call, chosen_at: null, choice_date: null, correction_revealed_at: null, reveal_date: null });
  e.assessments.push({ id: call, workflow_id: workflow, stage: "evaluate", status: "accepted", finished_at: instant("2026-11-27"), score, mode, provider, model: "Synthetic model (no provider called)", prompt_version: "fixture-p1", rubric_version: "fixture-r1", schema_version: "fixture-s1" });
}
export function progressUiFixture(empty = false) {
  const evidence = source();
  if (!empty) {
    evidence.sessions.push(session("learning-a", "2026-11-15", "completed", "learning", 3), session("learning-b", "2026-11-17", "completed", "learning", 5), session("review", "2026-11-18", "completed", "review", 2), session("draft", "2026-11-19", "draft", "learning", 9, 2));
    evidence.words.push(...[["w1", "learning-a", "2026-11-15"], ["w2", "learning-b", "2026-11-17"], ["w3", "draft", "2026-11-19"], ["w4", "draft", "2026-11-19"]].map(([id, session_id, date]) => ({ id, session_id, learn_date: date, created_at: instant(date), activity_date: id === "w3" ? null : date })));
    evidence.obligations.push(...[["o1", "w1", 1, "2026-11-16"], ["o2", "w2", 1, "2026-11-18"], ["o3", "w1", 7, "2026-11-22"], ["o4", "w2", 7, "2026-11-24"], ["o5", "w3", 7, "2026-11-26"], ["o6", "w4", 7, "2026-11-26"], ["o7", "w1", 3, "2026-11-18"], ["future", "w1", 14, "2026-11-29"]].map(([id, word_id, checkpoint, due_date]) => ({ id, word_id, checkpoint, due_date, kind: "milestone", created_at: instant("2026-11-15") })));
    checked(evidence, "a1", "w1", "2026-11-16", "2026-11-16", "remembered");
    checked(evidence, "a2", "w2", "2026-11-18", "2026-11-19", "forgot");
    checked(evidence, "a3", "w1", "2026-11-22", "2026-11-22", "remembered", true);
    checked(evidence, "a4", "w2", "2026-11-24", "2026-11-25", "forgot", true);
    checked(evidence, "a5", "w3", "2026-11-26", "2026-11-26", "remembered", true);
    checked(evidence, "extra", "w1", null, "2026-11-27", "remembered");
    scored(evidence, "day7", "a3", 2); scored(evidence, "day7", "a4", 0, "live", "Synthetic provider B");
    scored(evidence, "day0", "w1", 2); scored(evidence, "day0", "w2", 0); scored(evidence, "day0", "w4", 2, "mock");
    evidence.recalls.push(...[["w1", "remembered", "2026-11-15", "same_day_session_practice"], ["w2", "forgot", "2026-11-17", "same_day_session_practice"], ["w3", "remembered", "2026-11-20", "delayed_session_practice"]].map(([word_id, recall, date, timing_class]) => ({ word_id, recall, timing_class, attempted_at: instant(date), acknowledged_at: instant(date), acknowledgment_date: date })));
  }
  const report = calculateProgress(evidence, { throughDate: "2026-11-28", before: "2026-11-29T00:00:00Z" });
  const dates = Array.from({ length: 14 }, (_, i) => addDays("2026-11-15", i));
  const planned = dates.map(date => [5, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay()) ? 0 : 2);
  return { evidence, report, dates, planned };
}

// Independently counted values. Shared by browser assertions and static review.
export const populatedUiValues = {
  coverage: "4", "retention1-rate": "50.0%", "retention1-sample": "1/2 eligible tests", "retention1-completed": "2", "retention1-due": "2", "retention1-late": "1",
  "retention7-rate": "66.7%", "retention7-sample": "2/3 eligible tests", "retention7-completed": "3", "retention7-due": "4", "retention7-late": "1",
  "production7-rate": "50.0%", "production7-sample": "1/2 eligible tests", "production7-unscored": "1", "production7-score2": "1", "production7-other": "1", "production7-missing": "1", "production7-awaiting": "0", "production7-mock": "0",
  "reviews-rate": "71.4%", "reviews-sample": "5/7 eligible tests", "reviews-late": "2", "reviews-outstanding": "2", "reviews-completed": "5", "reviews-overdue": "2",
  "time-learning": "4.0 min", "time-review": "2.0 min", "time-MVD": "N/A", "time-learning-sessions": "2", "time-learning-total": "8.0", "time-review-sessions": "1", "time-review-total": "2.0", "time-MVD-sessions": "0", "time-MVD-total": "0.0",
  "activity-streak": "3", "activity-days": "9", "day0-recall": "50.0% (1/2)", "day0-production": "50.0% (1/2)", "day0-delayed": "1", "day0-unscored": "1", "day0-mock": "1",
};
