import { activeMilliseconds, validIntervals } from "../../lib/stopwatch.ts";
import type { Fraction, ProgressAssessment, ProgressEvidence, ProgressWindow } from "./contracts.ts";

export function fraction(numerator: number, denominator: number): Fraction {
  return { numerator, denominator, percent: denominator ? numerator / denominator * 100 : null };
}

// Primary/unique keys are the unit of evidence, never a joined row count.
function unique<T>(rows: T[], key: (row: T) => string): T[] {
  return [...new Map(rows.map(row => [key(row), row])).values()];
}

export function calculateProgress(evidence: ProgressEvidence, window: ProgressWindow) {
  const cutoff = Date.parse(window.before);
  if (!Number.isFinite(cutoff)) throw new Error("An exact reporting cutoff is required.");
  const before = (timestamp: string | null) => timestamp !== null && Number.isFinite(Date.parse(timestamp)) && Date.parse(timestamp) < cutoff;
  const inDates = (date: string) => date <= window.throughDate && (!window.fromDate || date >= window.fromDate);
  const words = unique(evidence.words, w => w.id).filter(w => before(w.created_at));
  const sessions = unique(evidence.sessions, s => s.id);
  const attempts = unique(evidence.attempts, a => a.id).filter(a => before(a.attempted_at));
  const official = new Map(attempts.filter(a => a.scheduled_date !== null).map(a => [`${a.word_id}:${a.scheduled_date}`, a]));
  const productions = new Map(evidence.productions.filter(p => before(p.created_at)).map(p => [p.attempt_id, p]));
  const feedback = new Map(evidence.feedback.filter(f => before(f.acknowledged_at)).map(f => [f.attempt_id, f]));
  const reveals = new Set(evidence.reveals.filter(r => before(r.revealed_at)).map(r => r.attempt_id));
  const complete = (id: string) => {
    const a = attempts.find(a => a.id === id);
    return !!a && reveals.has(id) && feedback.has(id) && (!a.requires_sentence || productions.has(id));
  };
  const due = unique(evidence.obligations, o => o.id).filter(o => o.kind === "milestone" && inDates(o.due_date) && before(o.created_at));
  const completed = due.filter(o => { const a = official.get(`${o.word_id}:${o.due_date}`); return !!a && complete(a.id); });
  const late = (items: typeof completed) => items.filter(o => {
    const a = official.get(`${o.word_id}:${o.due_date}`)!;
    return feedback.get(a.id)!.actual_date > o.due_date;
  }).length;
  function retention(checkpoint: number) {
    const eligibleDue = due.filter(o => o.checkpoint === checkpoint);
    const eligible = unique(completed.filter(o => o.checkpoint === checkpoint), o => official.get(`${o.word_id}:${o.due_date}`)!.id);
    const correct = eligible.filter(o => official.get(`${o.word_id}:${o.due_date}`)!.recall === "remembered").length;
    return { ...fraction(correct, eligible.length), due: eligibleDue.length, completed: eligible.length, late: late(eligible) };
  }
  const workflows = unique(evidence.workflows, f => f.id);
  const calls = new Map(evidence.assessments.filter(c => c.status === "accepted" && c.stage === "evaluate" && before(c.finished_at)).map(c => [c.id, c]));
  function accepted(purpose: string, source: string): ProgressAssessment | null {
    const f = workflows.find(f => f.purpose === purpose && (purpose === "day0" ? f.day0_word_id : f.day7_attempt_id) === source);
    const c = f?.evaluation_call_id ? calls.get(f.evaluation_call_id) : null;
    return c && c.workflow_id === f!.id && [0, 1, 2].includes(c.score!) ? c : null;
  }
  const day7Due = unique(due.filter(o => o.checkpoint === 7), o => `${o.word_id}:${o.due_date}`);
  let missing = 0, unscored = 0, mock = 0, awaitingCompletion = 0;
  const scored: ProgressAssessment[] = [];
  for (const o of day7Due) {
    const a = official.get(`${o.word_id}:${o.due_date}`);
    if (!a || !productions.has(a.id)) { missing++; continue; }
    const c = accepted("day7", a.id);
    if (!c) { unscored++; continue; }
    if (c.mode !== "live") { mock++; continue; }
    if (!complete(a.id)) { awaitingCompletion++; continue; }
    scored.push(c);
  }
  const provenance = (records: ProgressAssessment[]) => unique(records.map(c => ({ mode: c.mode, provider: c.provider || "unknown", model: c.model || "unknown", prompt: c.prompt_version || "unknown", rubric: c.rubric_version || "unknown", schema: c.schema_version || "unknown" })), c => JSON.stringify(c));
  const coverage = words.filter(w => inDates(w.learn_date));
  const eligibleSessions = sessions.filter(s => s.status === "completed" && before(s.closed_at) && before(s.created_at)
    && (!window.sessionsStartedAtOrAfter || Date.parse(s.created_at) >= Date.parse(window.sessionsStartedAtOrAfter)));
  const time = (["learning", "review", "MVD"] as const).map(type => {
    const group = eligibleSessions.filter(s => s.session_type === type);
    const valid = group.filter(s => validIntervals(s.intervals));
    const milliseconds = valid.reduce((sum, s) => sum + activeMilliseconds(s.intervals), 0);
    return { type, sessions: valid.length, unavailable: group.length - valid.length, minutes: milliseconds / 60000, averageMinutes: valid.length ? milliseconds / 60000 / valid.length : null };
  });
  const day0Words = new Set(coverage.map(w => w.id));
  const day0Calls = coverage.map(w => accepted("day0", w.id)).filter((c): c is ProgressAssessment => c !== null);
  const day0Live = day0Calls.filter(c => c.mode === "live");
  const day0Recalls = unique(evidence.recalls, r => r.word_id).filter(r => day0Words.has(r.word_id) && before(r.attempted_at) && before(r.acknowledged_at));
  const immediate = day0Recalls.filter(r => r.timing_class === "same_day_session_practice");
  const bySession = new Map(sessions.map(s => [s.id, s]));
  // Reproduce the accepted MVD evidence predicate as of the cutoff. Finish is
  // not an activity event; partially satisfied MVD targets confer no award.
  const qualifiedMvd = new Set(sessions.filter(s => {
    if (s.session_type !== "MVD" || attempts.some(a => a.session_id === s.id && !complete(a.id))) return false;
    if (s.mvd_path === "learn") return words.some(w => w.session_id === s.id && w.learn_date === s.local_date);
    const checked = attempts.filter(a => feedback.get(a.id)?.session_id === s.id && a.actual_date === s.local_date
      && feedback.get(a.id)?.actual_date === s.local_date && complete(a.id));
    if (s.mvd_path === "due") return s.mvd_targets.length > 0 && s.mvd_targets.every(id => checked.some(a => a.word_id === id && a.scheduled_date !== null));
    if (s.mvd_path === "extra") {
      const extra = checked.filter(a => a.scheduled_date === null && s.mvd_targets.includes(a.word_id));
      return new Set(extra.map(a => a.word_id)).size >= 2 || extra.some(a => productions.has(a.id));
    }
    return false;
  }).map(s => s.id));
  const activity = new Set<string>();
  const addActivity = (date: string | null | undefined, session?: string) => {
    const s = session ? bySession.get(session) : null;
    if (date && inDates(date) && (s?.session_type !== "MVD" || qualifiedMvd.has(s.id))) activity.add(date);
  };
  for (const w of words) addActivity(w.activity_date, w.session_id);
  for (const a of attempts) if (complete(a.id)) addActivity(feedback.get(a.id)!.actual_date, feedback.get(a.id)!.session_id);
  for (const s of sessions) if (qualifiedMvd.has(s.id)) addActivity(s.local_date, s.id);
  for (const r of evidence.recalls) if (before(r.acknowledged_at)) addActivity(r.acknowledgment_date, words.find(w => w.id === r.word_id)?.session_id);
  for (const f of workflows.filter(f => f.purpose === "day0")) {
    const session = words.find(w => w.id === f.day0_word_id)?.session_id;
    if (before(f.chosen_at)) addActivity(f.choice_date, session);
    if (before(f.correction_revealed_at)) addActivity(f.reveal_date, session);
  }
  const activeDates = [...activity].sort();
  return {
    coverage: { words: coverage.length, byDate: [...new Set(coverage.map(w => w.learn_date))].sort().map(date => ({ date, words: coverage.filter(w => w.learn_date === date).length })) },
    // Draft selected counts are mutable. Do not put them in a fixed report.
    quantities: sessions.filter(s => inDates(s.local_date) && before(s.created_at) && (!window.fromDate || s.status !== "draft" && before(s.closed_at))).map(s => ({ id: s.id, date: s.local_date, type: s.session_type, status: s.status, planned: s.planned_words, selected: s.chosen_words, actual: words.filter(w => w.session_id === s.id).length })),
    retention1: retention(1), retention7: retention(7),
    production7: { ...fraction(scored.filter(c => c.score === 2).length, scored.length), otherScored: scored.filter(c => c.score !== 2).length, missing, unscored, mock, awaitingCompletion, provenance: provenance(scored) },
    reviews: { ...fraction(completed.length, due.length), completed: completed.length, late: late(completed), outstanding: due.length - completed.length,
      overdue: due.filter(o => o.due_date < window.throughDate && !completed.some(c => c.id === o.id)).length },
    time,
    activity: { dates: activeDates, days: activeDates.length, streak: currentStreak(activeDates, window.throughDate), undatedLearning: coverage.filter(w => !w.activity_date && bySession.get(w.session_id)?.session_type !== "MVD").length },
    day0: { recall: fraction(immediate.filter(r => r.recall === "remembered").length, immediate.length), delayedPractice: day0Recalls.length - immediate.length,
      production: fraction(day0Live.filter(c => c.score === 2).length, day0Live.length), unscored: coverage.length - day0Calls.length, mock: day0Calls.length - day0Live.length, provenance: provenance(day0Live) },
  };
}

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function currentStreak(dates: string[], today: string) {
  const active = new Set(dates);
  let date = active.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (active.has(date)) { streak++; date = addDays(date, -1); }
  return streak;
}

export function recommendPlan(report: ReturnType<typeof calculateProgress>, manageable: boolean | null, sufficient: boolean | null) {
  if (manageable === null || sufficient !== true || report.retention7.percent === null || report.production7.percent === null || report.reviews.percent === null) return "review";
  // A lower bound below the activity guideline cannot establish failure when
  // historical qualifying learning still has unknown actual-action dates.
  if (report.activity.days < 12 && report.activity.undatedLearning > 0) return "review";
  if (!manageable || report.retention7.percent < 80 || report.production7.percent < 70 || report.reviews.percent < 80 || report.activity.days < 12) return "stay";
  return "consider3";
}
