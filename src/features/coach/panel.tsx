"use client";

import { useEffect, useRef, useState } from "react";
import { day0CoachAction } from "./actions";
import type { Day0Request, Day0Response } from "./contracts";
import type { LearnerChoice } from "./engine/contracts";

export function Day0CoachPanel({ wordId, target, disabled = false, beforeAction, onSaved, secondDraft, onSecondDraftChange }: { wordId: string; target: string; disabled?: boolean; beforeAction?: () => Promise<boolean>; onSaved?: (result: Day0Response) => void; secondDraft?: string; onSecondDraftChange?: (text: string) => void }) {
  const [response, setResponse] = useState<Day0Response>({ state: null, notice: null });
  const [busy, setBusy] = useState(false);
  const [second, setSecond] = useState("");
  const busyRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    day0CoachAction(wordId, { operation: "load" }).then(value => { if (active) setResponse(value); }).catch(() => {
      if (active) setResponse({ state: null, notice: { code: "connection", message: "Feedback status could not be loaded. Reconnect and refresh.", retryable: true } });
    });
    return () => { active = false; mounted.current = false; };
  }, [wordId]);
  async function send(request: Day0Request) {
    if (busyRef.current || disabled) return;
    busyRef.current = true; setBusy(true);
    try {
      if (request.operation !== "load" && beforeAction && !await beforeAction()) return;
      if (!mounted.current) return;
      const result = await day0CoachAction(wordId, request);
      if (!mounted.current) return; // Stored results survive navigation; late UI callbacks must not reset another wizard step.
      setResponse(result); onSaved?.(result);
    }
    catch { if (mounted.current) setResponse(previous => ({ ...previous, notice: { code: "connection", message: "Connection interrupted. Refresh saved status before retrying.", retryable: true } })); }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  }
  const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
  const operate = (operation: "evaluate" | "correct") => void send({ operation, key: crypto.randomUUID(), timezone: timezone() });
  const choose = (choice: LearnerChoice) => void send({ operation: "choose", key: crypto.randomUUID(), timezone: timezone(), choice });
  const { state, notice } = response;
  const live = state?.feedback_mode === "live";
  const secondValue = secondDraft ?? second;
  return <section className="stack" aria-label={`Day 0 Coach for ${target}`}>
    <div><h3>Day 0 Coach</h3><p className="fine-print">{live ? <><strong>AI-generated feedback · Private pilot</strong> · Potentially imperfect; not human-validated.</> : <><strong>Mock / Test Feedback</strong> · Synthetic fixture feedback, not a verified live linguistic assessment.</>}</p></div>
    {state?.historical && <p className="fine-print">This follow-up keeps the original closed session and its completion unchanged.</p>}
    {state?.usage && (state.stage==="awaiting_evaluation" ? state.usage.remaining<2 : ["awaiting_choice","awaiting_correction"].includes(state.stage) && state.usage.remaining<1) &&
      <p role="status" className="notice">{state.usage.remaining} AI requests remain today. {state.stage==="awaiting_evaluation"?"A new evaluation and correction need at least two requests.":"Preparing correction needs one more request."} Your work is saved. Daily accounting resets at {state.usage.reset_at.replace("T"," ").replace("Z"," UTC")}; external provider limits may still apply.</p>}
    {notice && <p role="status" className="error-message">{notice.message}</p>}
    {state?.transport?.status === "running" && <p role="status">Feedback is in progress. Your evidence is saved; refresh status before retrying.</p>}
    {state?.transport?.status === "failed" && !notice && <p role="status">Feedback is pending after {state.transport.error_class?.replaceAll("_", " ")}. Your evidence is saved.</p>}
    {!state && <p className="fine-print">Saved feedback will appear when the coach connection is available.</p>}
    {state?.stage === "awaiting_evaluation" && <button className="button secondary" disabled={busy || disabled} onClick={() => operate("evaluate")}>{live ? "Request AI feedback" : "Request test feedback"}</button>}
    {state?.evaluation && <div className="stack"><p><strong>First assessment: {state.evaluation.score} / 2</strong></p><p>{state.evaluation.reason}</p>
      {!!state.evaluation.hints.length && <ul>{state.evaluation.hints.map((hint, index) => <li key={index}>{hint}</li>)}</ul>}</div>}
    {state?.stage === "awaiting_choice" && <div className="stack">
      <label>Independent second attempt for {target}<textarea aria-label={`Independent second attempt for ${target}`} maxLength={5000} value={secondValue} disabled={busy || disabled} onChange={event => { setSecond(event.target.value); onSecondDraftChange?.(event.target.value); }} /></label>
      <div className="flex flex-wrap gap-4"><button className="button" disabled={busy || disabled || !secondValue.trim()} onClick={() => choose({ kind: "second_attempt", second_sentence: secondValue })}>Save second attempt</button>
        <button className="button secondary" disabled={busy || disabled} onClick={() => choose({ kind: "cant_correct" })}>I can&apos;t correct it</button>
        {state.evaluation?.score === 2 && <button className="button secondary" disabled={busy || disabled} onClick={() => choose({ kind: "no_correction_needed" })}>No correction needed</button>}</div>
    </div>}
    {state?.choice && <p className="preserved-text"><strong>Saved learner step: </strong>{state.choice.kind === "second_attempt" ? state.choice.second_sentence : state.choice.kind === "no_correction_needed" ? "No correction needed" : "I can't correct it"}</p>}
    {state?.stage === "awaiting_correction" && <button className="button secondary" disabled={busy || disabled} onClick={() => operate("correct")}>{live ? "Prepare AI correction" : "Prepare test correction"}</button>}
    {state?.stage === "correction_ready" && <button className="button" disabled={busy || disabled} onClick={() => void send({ operation: "reveal", timezone: timezone() })}>Reveal correction</button>}
    {state?.stage === "feedback_complete" && state.correction && <div className="stack"><span className="eyebrow">REVEALED CORRECTION · FIRST SCORE PRESERVED</span>
      <p className="preserved-text">{state.correction.corrected_version}</p><p>{state.correction.explanation}</p>
      {state.correction.pattern && <p>{state.correction.pattern}</p>}{state.correction.alternative && <p>Alternative: {state.correction.alternative}</p>}</div>}
    <button className="text-button" disabled={busy || disabled} onClick={() => void send({ operation: "load" })}>{busy ? "Saving feedback…" : "Refresh saved feedback"}</button>
  </section>;
}
