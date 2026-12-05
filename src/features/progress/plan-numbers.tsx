"use client";
import { useEffect, useState } from "react";
import { currentLearningPlan } from "./actions";
import { useLocalDate } from "@/lib/use-local-date";
export function PlanNumbers() {
  const [words, setWords] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const date = useLocalDate();
  useEffect(() => {
    let mounted = true;
    if (!date) return;
    currentLearningPlan(Intl.DateTimeFormat().resolvedOptions().timeZone).then(plan => { if (mounted) setWords(plan.words); }).catch(() => { if (mounted) setError(true); });
    return () => { mounted = false; };
  }, [date]);
  if (error) return <p role="alert">The current plan could not be loaded. Reload before starting new work.</p>;
  return <div className="plan-numbers"><div><strong>{words ?? "…"}<small> words / day</small></strong><span>Sunday–Thursday · effective plan</span></div><div><strong>{words === null ? "…" : words * 5}<small> words / week</small></strong><span>Original pilot target: 20 words</span></div></div>;
}
