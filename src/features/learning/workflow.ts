import type { LearningDraft, WordDraft } from "../../lib/model.ts";
import { isUuid, validDate } from "../../lib/model.ts";
import type { LearningWord } from "./contracts.ts";

export function validLearningDraft(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const d = value as Record<string, unknown>;
  for (const key of ["connected_paragraph", "second_sentence"]) if (d[key] !== undefined && (typeof d[key] !== "string" || (d[key] as string).length > 5000)) return false;
  if (d.end_step !== undefined && !["paragraph", "recall", "summary"].includes(String(d.end_step))) return false;
  if (d.focus_word !== undefined && d.focus_word !== null && !isUuid(d.focus_word)) return false;
  if (d.second_word !== undefined && !isUuid(d.second_word)) return false;
  if (d.action_timezone !== undefined && (typeof d.action_timezone !== "string" || d.action_timezone.length > 100)) return false;
  if (d.exceptional_date !== undefined && d.exceptional_date !== null && !validDate(d.exceptional_date)) return false;
  return true; // Preserve unrelated existing learning/recovery keys.
}

export function learningStep(words: LearningWord[], count: number, draft: LearningDraft | undefined):
  { step: "coach"; word: LearningWord } | { step: "acquire" | "paragraph" | "recall" | "summary" } {
  const focused = words.find(w => w.id === draft?.focus_word);
  const unfinished = words.find(w => w.feedback !== "feedback_complete");
  if (focused || unfinished) return { step: "coach", word: (focused ?? unfinished)! };
  if (words.length < count) return { step: "acquire" };
  if (draft?.end_step === "paragraph" || !draft?.end_step) return { step: "paragraph" };
  return { step: words.some(w => !w.recall?.acknowledged_at) ? "recall" : "summary" };
}

export function pendingLearning(words: LearningWord[], chosen: number): string[] {
  return [
    ...(words.length !== chosen ? [`${words.length}/${chosen} selected words saved`] : []),
    ...words.filter(w => w.feedback !== "feedback_complete").map(w => `${w.target}: feedback or explicit correction reveal pending`),
    ...words.filter(w => !w.recall?.acknowledged_at).map(w => `${w.target}: quick recall and answer check pending`),
  ];
}

// Discard only a consumed word, retaining the canonical cloud learning/review/
// recovery metadata. A lost save response must not erase the rest of the draft.
export function removeConsumedWord(draft: WordDraft, saved: string[]): WordDraft {
  if (!draft.id || !saved.includes(draft.id)) return draft;
  const remaining = { ...draft };
  for (const key of ["id", "target", "learn_date", "meaning", "part_of_speech", "source_example", "source_url", "context", "word_family", "synonym", "first_sentence", "stage"] as const) delete remaining[key];
  return remaining;
}
