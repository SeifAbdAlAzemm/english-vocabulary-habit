import type { Session } from "@/lib/model";
import type { LearningWord } from "./contracts";
import { pendingLearning } from "./workflow";
import { activeMilliseconds, formatTime } from "@/lib/stopwatch";

export function LearningSummary({ session, words, reviewChecks }: { session: Session; words: LearningWord[]; reviewChecks: number }) {
  const pending = pendingLearning(words, session.chosen_words);
  return <section className="stack" aria-label="Learning session summary">
    <h3>Learning session summary</h3>
    <p>Planned daily target: {session.planned_words} words · Selected for this session: {session.chosen_words} · Actual words saved: {words.length}</p>
    <p>{reviewChecks} reviews answer-checked · {formatTime(activeMilliseconds(session.intervals))} active study time, excluding pauses and recovery.</p>
    <p>Original session date: {session.local_date}{session.completion_date ? ` · Actual completion date: ${session.completion_date} (${session.completion_timezone})` : session.status === "completed" ? " · Local completion attribution was not recorded for this historical session." : " · Completion not yet recorded."}</p>
    <p className="fine-print">Saved word count is coverage, not mastery or a daily activity award. A flexible session quantity does not change its recorded daily target. Session work may span multiple dates.</p>
    {pending.length > 0 && <div><strong>Pending learner work</strong><ul>{pending.map(item => <li key={item}>{item}</li>)}</ul></div>}
    <ul>{words.map(w => <li key={w.id}><strong>{w.target}</strong> · Learned {w.learn_date} · {w.feedback === "feedback_complete" ? "Feedback explicitly revealed" : "Feedback pending"}
      {w.recall ? <p>{w.recall.timing_class === "delayed_session_practice" ? "delayed_session_practice — procedural recovery, not immediate Day 0 recall or delayed retention" : "Day 0 session-end practice — excluded from delayed retention"} · First result: {w.recall.recall} · {w.recall.actual_date} ({w.recall.timezone}) · {w.recall.acknowledged_at ? "Answer checked" : "Answer check pending"}</p> : <p>Quick recall pending.</p>}
      {w.recall && <p className="fine-print">Answer revealed: {w.recall.reveal_date ? `${w.recall.reveal_date} (${w.recall.reveal_timezone})` : "pending"} · Answer checked: {w.recall.acknowledgment_date ? `${w.recall.acknowledgment_date} (${w.recall.acknowledgment_timezone})` : "pending"}</p>}
      <p className="fine-print">Upcoming / outstanding scheduled reviews: {w.schedule.filter(s => !s.completed).map(s => `+${s.checkpoint}: ${s.due_date}`).join(" · ") || "None outstanding"}</p>
    </li>)}</ul>
    {session.draft.learning?.connected_paragraph && <div><strong>Optional connected paragraph · preserved</strong><p className="preserved-text" dir="auto">{session.draft.learning.connected_paragraph}</p></div>}
  </section>;
}
