export type Recall = {
  recall: "remembered" | "forgot";
  attempted_at: string;
  actual_date: string;
  timezone: string;
  timing_class: "same_day_session_practice" | "delayed_session_practice";
  revealed_at: string | null;
  reveal_date: string | null;
  reveal_timezone: string | null;
  acknowledged_at: string | null;
  acknowledgment_date: string | null;
  acknowledgment_timezone: string | null;
};
export type LearningWord = {
  id: string; session_id: string; target: string; learn_date: string; first_sentence: string;
  feedback: "awaiting_evaluation" | "awaiting_choice" | "awaiting_correction" | "correction_ready" | "feedback_complete";
  recall: Recall | null;
  // Only populated after the persisted reveal; never a speculative UI flag.
  answer: string | null;
  schedule: { checkpoint: number | null; due_date: string; completed: boolean }[];
};
export type LearningState = { words: LearningWord[]; qualified: boolean; reviewChecks: number };
