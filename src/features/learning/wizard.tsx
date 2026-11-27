"use client";
import type { LearningDraft, Session } from "@/lib/model";
import { Day0CoachPanel } from "@/features/coach/panel";
import { quickRecall } from "./actions";
import type { LearningState } from "./contracts";
import { learningStep } from "./workflow";
import { LearningSummary } from "./summary";
import { useLocalDate } from "@/lib/use-local-date";

type Props = {
  session: Session; evidence: LearningState | null; disabled: boolean;
  change: (patch: Partial<LearningDraft>) => void;
  refresh: () => Promise<void>;
  prepareCoach: () => Promise<boolean>;
  run: (operation: (snapshot: Session) => Promise<{ error?: string }>) => Promise<boolean>;
  finish: () => Promise<void>;
};
export function LearningWizard({ session, evidence, disabled, change, refresh, prepareCoach, run, finish }: Props) {
  const today = useLocalDate();
  const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
  const step = evidence && learningStep(evidence.words, session.chosen_words, session.draft.learning);
  const pendingRecall = evidence?.words.find(w => !w.recall?.acknowledged_at);
  const delayed = pendingRecall?.recall ? pendingRecall.recall.timing_class === "delayed_session_practice" : Boolean(today && pendingRecall && today > pendingRecall.learn_date);
  async function move(patch: Partial<LearningDraft>) { change(patch); await run(async () => ({})); }
  async function practice(action: "recall" | "reveal" | "acknowledge", recall: "remembered" | "forgot" | null = null) {
    if (pendingRecall) await run(s => quickRecall(s.id, s.version, pendingRecall.id, action, recall, timezone()));
  }
  return <section className="stack" aria-label="Regular learning wizard">
    <p className="fine-print">Due reviews → {session.chosen_words} selected words → feedback → optional paragraph → quick recall → Finish Session</p>
    {evidence && <p className="fine-print">Answer checks recorded in this session: {evidence.reviewChecks}.</p>}
    {!step || !evidence ? <p role="status">Loading saved learning evidence…</p> : <>
      {step.step === "acquire" && <div><span className="eyebrow">WORD {evidence.words.length + 1} OF {session.chosen_words}</span><p>Save your independent first sentence, then continue here into feedback.</p></div>}
      {step.step === "coach" && <div className="stack"><h2>Feedback for {step.word.target}</h2><p className="preserved-text">Original first sentence: {step.word.first_sentence}</p>
        <Day0CoachPanel key={step.word.id} wordId={step.word.id} target={step.word.target} disabled={disabled} beforeAction={prepareCoach}
          secondDraft={session.draft.learning?.second_word === step.word.id ? session.draft.learning.second_sentence ?? "" : ""}
          onSecondDraftChange={text => change({ second_word: step.word.id, second_sentence: text })}
          onSaved={result => {
            if (result.state?.choice) change({ second_word: undefined, second_sentence: undefined });
            if (result.state?.stage === "feedback_complete") change({ focus_word: step.word.id });
            void refresh();
          }} />
        {step.word.feedback === "feedback_complete" && <button className="button" disabled={disabled} onClick={() => void move({ focus_word: null })}>Continue after feedback →</button>}
      </div>}
      {step.step === "paragraph" && <div className="stack"><h2>Optional connected paragraph</h2><p>Connect {evidence.words.map(w => w.target).join(", ")} in your own paragraph if useful. This does not affect Production Accuracy or completion.</p>
        <label>Connected paragraph (optional)<textarea aria-label="Connected paragraph (optional)" maxLength={5000} disabled={disabled} value={session.draft.learning?.connected_paragraph ?? ""} onChange={e => change({ connected_paragraph: e.target.value })} /></label>
        <button className="button" disabled={disabled} onClick={() => void move({ end_step: "recall", focus_word: null })}>Save paragraph & continue →</button>
        <button className="text-button" disabled={disabled} onClick={() => void move({ end_step: "recall", focus_word: null })}>Skip optional paragraph →</button>
      </div>}
      {step.step === "recall" && pendingRecall && <section className="stack" aria-label="Session quick recall">
        <h2>Quick meaning recall</h2><div className="target-prompt"><strong>{pendingRecall.target}</strong></div>
        <p>Recall the meaning mentally before revealing it. This is session-end practice, never a scheduled retention test.</p>
        {delayed && <p className="notice">delayed_session_practice · Retrieval after the original learning day; procedural recovery only, not an observed immediate Day 0 result.</p>}
        {!pendingRecall.recall ? <div className="review-decisions"><button className="button" disabled={disabled} onClick={() => void practice("recall", "remembered")}>Quick recall: Remembered</button><button className="button secondary" disabled={disabled} onClick={() => void practice("recall", "forgot")}>Quick recall: Forgot</button></div> : <>
          <p>First result saved: {pendingRecall.recall.recall} · {pendingRecall.recall.actual_date} ({pendingRecall.recall.timezone}). This cannot be changed.</p>
          {!pendingRecall.recall.revealed_at ? <button className="button" disabled={disabled} onClick={() => void practice("reveal")}>Reveal quick-recall meaning</button> : <>
            <p className="notice preserved-text" data-testid="quick-recall-meaning" dir="auto">{pendingRecall.answer}</p>
            <button className="button" disabled={disabled} onClick={() => void practice("acknowledge")}>I checked the quick-recall answer</button>
          </>}
        </>}
        <button className="text-button" disabled={disabled} onClick={() => void move({ end_step: "paragraph" })}>Back to optional paragraph</button>
      </section>}
      {step.step === "summary" && <div className="stack"><LearningSummary session={session} words={evidence.words} reviewChecks={evidence.reviewChecks} />
        {!evidence.qualified && <p role="status">Completion is blocked by stored evidence. Check required reviews and every started answer check, selected count, feedback and quick recall.</p>}
        <button className="button" disabled={disabled || !evidence.qualified} onClick={() => void finish()}>Finish Session</button>
        <button className="text-button" disabled={disabled} onClick={() => void move({ end_step: "paragraph" })}>Edit optional paragraph</button>
      </div>}
    </>}
    <button className="text-button" disabled={disabled} onClick={() => void refresh()}>Refresh saved learning evidence</button>
  </section>;
}
