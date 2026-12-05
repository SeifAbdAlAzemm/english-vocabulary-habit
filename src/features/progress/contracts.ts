import type { Interval } from "../../lib/model.ts";

// Flat, text-free projections of the actual evidence tables. Keeping the
// optional one-to-one relations separate avoids PostgREST object/array ambiguity
// and prevents shared milestone/remedial attempts from multiplying scores.
export type ProgressWord = { id: string; session_id: string; learn_date: string; created_at: string; activity_date?: string | null };
export type ProgressSession = {
  id: string; local_date: string; session_type: "learning" | "review" | "MVD";
  planned_words: number; chosen_words: number; status: string;
  closed_at: string | null; created_at: string; intervals: Interval[];
  mvd_path: string | null; mvd_targets: string[];
};
export type ProgressObligation = { id: string; word_id: string; kind: string; checkpoint: number | null; due_date: string; created_at: string };
export type ProgressAttempt = { id: string; session_id: string; word_id: string; scheduled_date: string | null; recall: string; attempted_at: string; actual_date: string; requires_sentence: boolean };
export type ProgressProduction = { attempt_id: string; created_at: string };
export type ProgressFeedback = { attempt_id: string; session_id: string; acknowledged_at: string; actual_date: string };
export type ProgressReveal = { attempt_id: string; revealed_at: string };
export type ProgressRecall = { word_id: string; recall: string; attempted_at: string; timing_class: string; acknowledged_at: string | null; acknowledgment_date: string | null };
export type ProgressWorkflow = { id: string; purpose: string; day0_word_id: string | null; day7_attempt_id: string | null; evaluation_call_id: string | null; chosen_at: string | null; choice_date: string | null; correction_revealed_at: string | null; reveal_date: string | null };
export type ProgressAssessment = {
  id: string; workflow_id: string; stage: string; status: string; finished_at: string | null;
  score: number | null; mode: string; provider: string; model: string;
  prompt_version: string; rubric_version: string; schema_version: string;
};
export type ProgressEvidence = {
  words: ProgressWord[]; sessions: ProgressSession[]; obligations: ProgressObligation[];
  attempts: ProgressAttempt[]; productions: ProgressProduction[]; feedback: ProgressFeedback[];
  reveals: ProgressReveal[]; recalls: ProgressRecall[]; workflows: ProgressWorkflow[];
  assessments: ProgressAssessment[];
};

// No calendar/timezone policy is inferred here. Callers supply the exact
// reporting date and exclusive timestamp cutoff from their approved window.
export type ProgressWindow = { throughDate: string; before: string; fromDate?: string; sessionsStartedAtOrAfter?: string };
export type Fraction = { numerator: number; denominator: number; percent: number | null };
export type LearningPilot = {
  user_id: string; started_at: string; start_date: string; reporting_timezone: string; end_date: string; cutoff_at: string;
  planned_words: number; target_words: number; decision: "adopt" | "stay" | null;
  decided_at: string | null; decision_date: string | null; decision_timezone: string | null;
  effective_date: string | null; previous_words: number | null; next_words: number | null;
  time_manageable: boolean | null; evidence_sufficient: boolean | null;
};
