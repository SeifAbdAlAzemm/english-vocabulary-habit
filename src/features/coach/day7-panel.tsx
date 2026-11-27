"use client";

import { useEffect, useRef, useState } from "react";
import { day7CoachAction } from "./actions";
import type { Day7Request, Day7Response } from "./contracts";

export function Day7CoachPanel({ attemptId, target, disabled = false }: { attemptId: string; target: string; disabled?: boolean }) {
  const [response, setResponse] = useState<Day7Response>({ state: null, notice: null });
  const [busy, setBusy] = useState(false); const busyRef = useRef(false);
  useEffect(() => {
    let active = true;
    day7CoachAction(attemptId, { operation: "load" }).then(value => { if (active) setResponse(value); }).catch(() => {
      if (active) setResponse({ state: null, notice: { code: "connection", message: "Saved Day +7 assessment could not be loaded. Refresh when connected.", retryable: true } });
    });
    return () => { active = false; };
  }, [attemptId]);
  async function send(request: Day7Request) {
    if (busyRef.current || disabled) return; busyRef.current = true; setBusy(true);
    try { setResponse(await day7CoachAction(attemptId, request)); }
    catch { setResponse(previous => ({ ...previous, notice: { code: "connection", message: "Connection interrupted. Refresh saved evaluation before retrying.", retryable: true } })); }
    finally { busyRef.current = false; setBusy(false); }
  }
  const { state, notice } = response;
  const live = state?.feedback_mode === "live";
  const suspected = state?.independence?.historical && ["exact", "normalized", "near", "invalid"].includes(state.independence.classification);
  return <section className="stack" aria-label={`Day +7 evaluation for ${target}`}>
    <div><h3>Day +7 production assessment</h3><p className="fine-print">{live ? <><strong>AI-generated feedback · Private pilot</strong> · Potentially imperfect; not human-validated.</> : <><strong>Mock / Test Feedback</strong> · Synthetic fixture feedback, not a verified live linguistic assessment.</>}</p></div>
    <p className="fine-print">Evaluation is separate from recall and answer checking. Pending feedback does not block review completion. This is Stage 1 only.</p>
    {suspected && <p role="status" className="notice">Historical copy-check annotation: {state!.independence!.classification}. The original sentence, completed review and official metrics are unchanged. A linguistic score does not establish independent authorship.</p>}
    {state?.independence?.classification === "near" && !state.independence.historical && <p className="fine-print">The near-match warning was explicitly acknowledged when this production was saved.</p>}
    {notice && <p role="status" className="error-message">{notice.message}</p>}
    {state?.transport?.status === "running" && <p role="status">Evaluation is in progress. Refresh saved status or retry after the lease expires.</p>}
    {state?.transport?.status === "failed" && !notice && <p role="status">Evaluation is pending after {state.transport.error_class?.replaceAll("_", " ")}. No score has been invented.</p>}
    {state?.evaluation ? <div className="stack"><p><strong>First Day +7 assessment: {state.evaluation.score} / 2</strong></p><p>{state.evaluation.reason}</p>
      {!!state.evaluation.hints.length && <ul>{state.evaluation.hints.map((hint, index) => <li key={index}>{hint}</li>)}</ul>}</div>
      : <><p className="fine-print">Unscored · no score assigned.</p>{state && <button className="button secondary" disabled={busy || disabled} onClick={() => void send({ operation: "evaluate", key: crypto.randomUUID(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })}>{live ? "Request Day +7 AI evaluation" : "Request Day +7 test evaluation"}</button>}</>}
    <button className="text-button" disabled={busy || disabled} onClick={() => void send({ operation: "load" })}>{busy ? "Checking saved evaluation…" : "Refresh Day +7 evaluation"}</button>
  </section>;
}
