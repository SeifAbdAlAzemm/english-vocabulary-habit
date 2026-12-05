import Link from "next/link";
import type { Session, WordInput } from "@/lib/model";
import { activeMilliseconds, formatTime } from "@/lib/stopwatch";
import { LearningSummary } from "@/features/learning/summary";
import type { LearningWord } from "@/features/learning/contracts";

export type HistoricalSession = Session & { words: { count: number }[]; review_attempts: { count: number }[]; review_feedback: { count: number }[] };

const fields: [keyof WordInput, string][] = [
  ["target", "Unsubmitted target word"], ["learn_date", "Learning date"],
  ["meaning", "Meaning draft"], ["part_of_speech", "Part of speech"],
  ["source_example", "Source example"], ["source_url", "Source attribution"],
  ["context", "Useful context"], ["word_family", "Word family"],
  ["synonym", "Synonym"], ["first_sentence", "Unsubmitted sentence draft"],
];

export function SessionHistory({ sessions, learningWords = [], learningError = false }: { sessions: HistoricalSession[]; learningWords?: LearningWord[]; learningError?: boolean }) {
  return <section className="section stack">
    <div><h2>Session history</h2><p className="muted">Most recent 20 closed sessions. Unfinished work is preserved here; saved words remain in <Link href="/words">My Words</Link>.</p></div>
    {sessions.length === 0 ? <p className="muted">No closed sessions yet.</p> : sessions.map(session => <article className="card" key={session.id}>
      <div className="section-heading"><h3>{session.local_date} · {session.session_type}</h3><span className="pill neutral">{session.status === "completed" ? "Practice completed" : "Closed unfinished"}</span></div>
      <p className="muted">{session.words[0]?.count ?? 0}/{session.chosen_words} selected words saved · {formatTime(activeMilliseconds(session.intervals))} active time · Plan: {session.planned_words} words / learning day</p>
      <p>{session.review_attempts?.[0]?.count ?? 0} recorded recall attempts · {session.review_feedback?.[0]?.count ?? 0} answer checks · {session.mvd_path ? `MVD path: ${session.mvd_path}` : ""}</p>
      {session.session_type === "learning" && <details className="mt-4"><summary>Learning evidence & summary · read-only</summary>{learningError ? <p role="status">Learning details could not be loaded. Recorded history is unchanged.</p> : <LearningSummary session={session} words={learningWords.filter(w => w.session_id === session.id)} reviewChecks={session.review_feedback?.[0]?.count ?? 0} />}</details>}
      <details className="mt-4"><summary>Preserved unfinished work · read-only</summary><p className="fine-print">Closed {session.closed_at ? new Date(session.closed_at).toISOString() : ""}. {session.status === "completed" ? "Recorded completed practice; later closure does not award another active date." : "Not a completed session."}</p><dl>
        {fields.filter(([field]) => session.draft[field]).map(([field, label]) => <div key={field}><dt>{label}</dt><dd className="preserved-text" dir="auto">{session.draft[field]}</dd></div>)}
      </dl>{session.draft.learning?.second_sentence && <p className="preserved-text" dir="auto">Unsubmitted self-correction draft: {session.draft.learning.second_sentence}</p>}{session.draft.learning?.connected_paragraph && <p className="preserved-text" dir="auto">Optional connected paragraph: {session.draft.learning.connected_paragraph}</p>}{session.draft.review?.sentence && <p className="preserved-text" dir="auto">Unsubmitted independent review sentence: {session.draft.review.sentence}</p>}{!session.draft.target && !session.draft.first_sentence && !session.draft.review?.sentence && !session.draft.learning?.connected_paragraph && !session.draft.learning?.second_sentence && <p>No unfinished word or sentence text was recorded.</p>}</details>
    </article>)}
  </section>;
}
