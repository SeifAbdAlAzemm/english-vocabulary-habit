"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { LearningPilot } from "./contracts";
import { decideLearningPlan, startLearningPilot } from "./actions";
import { recommendPlan, type calculateProgress } from "./calculate";
import { useLocalDate } from "@/lib/use-local-date";
import "./progress.css";

export function ProgressTimezone({ timezone }: { timezone?: string }) {
  const router = useRouter();
  useEffect(() => {
    const actual = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timezone !== actual) router.replace(`/progress?timezone=${encodeURIComponent(actual)}`);
  }, [timezone, router]);
  return timezone ? <p className="fine-print">Current learner calendar: {timezone}. Stored activity dates keep their original attribution.</p> : <p role="status">Loading your learner-local calendar…</p>;
}

export function PilotControls({ pilot, enabled, timezone, report, ended }: {
  pilot: LearningPilot | null; enabled: boolean; timezone: string;
  report: ReturnType<typeof calculateProgress> | null; ended: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ready = useLocalDate() !== null;
  const [manageable, setManageable] = useState<boolean | null>(pilot?.time_manageable ?? null);
  const [sufficient, setSufficient] = useState<boolean | null>(pilot?.evidence_sufficient ?? null);
  const recommendation = report ? recommendPlan(report, manageable, sufficient) : "review";
  function submit(decision?: "adopt" | "stay") {
    setError("");
    start(async () => {
      try {
        const result = decision ? await decideLearningPlan(decision, timezone, manageable, sufficient) : await startLearningPilot(timezone);
        if (result.error) setError(result.error); else router.refresh();
      } catch { setError("The action could not be confirmed. Reload to check saved state before retrying."); }
    });
  }
  if (!pilot) return <div className="vh-progress-controls vh-progress-startControls" aria-busy={pending}>
    <button className="button" disabled={!enabled || pending || !ready} onClick={() => submit()}>{!enabled && <span aria-hidden="true">⊘&nbsp; </span>}Start 14-Day Pilot</button>
    <div>{!enabled && <span className="vh-progress-availability">Unavailable · not started</span>}{enabled
      ? <p className="fine-print">Starts today in the displayed timezone. Fourteen consecutive calendar days; cannot be reset or extended. Starting alone is not learning activity.</p>
      : <details className="vh-progress-startRequirements"><summary>Why unavailable?</summary><p className="fine-print">Not started. Activation remains unavailable until separately approved operational enablement after Slices 04 and 05 and the verified clean-data transition.</p></details>}
    </div>{error && <p role="alert" className="error-message">{error}</p>}
  </div>;
  if (!ended || !report) return <p className="fine-print">Plan evaluation becomes available after the end of Day 14. Reviews continue on their original dates.</p>;
  if (pilot.decision) return <p role="status">Saved choice: {pilot.decision === "adopt" ? "Adopt 3 words per learning day" : "Stay at 2"}. Previous plan: {pilot.previous_words}; new plan: {pilot.next_words}. Decided {pilot.decision_date} ({pilot.decision_timezone}); effective {pilot.effective_date}. Existing sessions keep their original plan.</p>;
  return <div className={`stack vh-progress-controls`} aria-busy={pending}>
    <label>Was the active study time manageable?<select value={manageable === null ? "" : String(manageable)} onChange={e => setManageable(e.target.value === "" ? null : e.target.value === "true")}><option value="">Not yet judged</option><option value="true">Yes</option><option value="false">No</option></select></label>
    <label>Is this evidence sufficient for your decision?<select value={sufficient === null ? "" : String(sufficient)} onChange={e => setSufficient(e.target.value === "" ? null : e.target.value === "true")}><option value="">Uncertain</option><option value="true">Yes</option><option value="false">No / insufficient</option></select></label>
    <p role="status">{recommendation === "consider3" ? "Suggested next plan: consider 3 new words per learning day (15/week)." : recommendation === "stay" ? "A known guideline is unmet. Suggested next plan: stay at 2." : "Review Results: evidence or time judgment remains uncertain."}</p>
    <p className="fine-print">Experimental guidelines: +7 recall ≥80%, +7 production ≥70%, reviews ≥80%, activity ≥12/14. Small or late samples call for caution; there is no invented minimum sample size. These indicators do not establish educational quality. The guidelines are advisory: you may adopt 3 even when they are unmet, after answering Yes to both judgments.</p>
    <div className="vh-progress-actions"><button className="button" disabled={!ready || pending || manageable !== true || sufficient !== true} onClick={() => submit("adopt")}>Adopt</button><button className="button secondary" disabled={!ready || pending || manageable === null || sufficient === null} onClick={() => submit("stay")}>Stay at 2</button><a className="button secondary" href="#pilot-report">Review Results</a></div>
    <p className="fine-print">A saved choice takes effect on the next local calendar day and cannot be replaced by a conflicting submission. Review Results makes no plan change.</p>
    {error && <p role="alert" className="error-message">{error}</p>}
  </div>;
}
