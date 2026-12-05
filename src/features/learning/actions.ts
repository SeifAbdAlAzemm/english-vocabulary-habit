"use server";
import { revalidatePath } from "next/cache";
import { requireLearner } from "@/lib/supabase/server";
import { isUuid, validateWord } from "@/lib/model";
import { validIntervals } from "@/lib/stopwatch";
import { loadLearningWords } from "./repository.ts";
import type { LearningState } from "./contracts.ts";

function validSnapshot(id: string, version: number, timezone: string) {
  if (!isUuid(id) || !Number.isInteger(version) || version < 0 || typeof timezone !== "string" || timezone.length > 100) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }).format(); return true; } catch { return false; }
}
function storageError(code?: string) {
  return { error: code === "40001" ? "This draft changed elsewhere. Reload before continuing; your local copy is kept."
    : "This step could not be confirmed. Refresh saved learning evidence before retrying. Required reviews, learner gates and the original sentence are preserved." };
}
export async function learningState(id: string): Promise<LearningState> {
  const { supabase, user } = await requireLearner();
  if (!isUuid(id)) throw new Error("Invalid learning session.");
  const owned = await supabase.from("study_sessions").select("id,session_type").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (owned.error || owned.data?.session_type !== "learning") throw new Error("Owned regular learning session required.");
  const [words, qualified, checks] = await Promise.all([loadLearningWords(supabase, user.id, [id]), supabase.rpc("session_has_completion_evidence", { p_id: id }),
    supabase.from("review_feedback").select("attempt_id", { count: "exact", head: true }).eq("user_id", user.id).eq("session_id", id)]);
  if (qualified.error || checks.error) throw new Error("Completion evidence could not be loaded.");
  // A partial attempt may have started in an older session. Count checks in
  // this session, rather than counting only attempts originally created here.
  return { words, qualified: qualified.data === true, reviewChecks: checks.count ?? 0 };
}
export async function saveLearningWord(id: string, version: number, input: unknown, intervals: unknown, timezone: string, exceptional: boolean) {
  const { supabase } = await requireLearner();
  if (!validSnapshot(id, version, timezone) || !validIntervals(intervals) || typeof exceptional !== "boolean") return { error: "Invalid learning snapshot. Your draft is kept." };
  let word;
  try { word = validateWord(input); } catch { return { error: "Check the required word fields, source URL and independent sentence." }; }
  const args = { p_session: id, p_version: version, p_word: word, p_intervals: intervals, p_timezone: timezone, p_exceptional: exceptional };
  let { error } = await supabase.rpc("save_dated_learning_word", args);
  // Preserve the accepted workflow while the additive schema awaits release.
  // A missing RPC did not execute a write; other failures never trigger retry.
  if (error?.code === "PGRST202") ({ error } = await supabase.rpc("save_learning_word", args));
  if (error) return storageError(error.code);
  revalidatePath("/words"); revalidatePath("/");
  return { saved: true, reloadDraft: true };
}
export async function quickRecall(id: string, version: number, word: string, step: string, recall: string | null, timezone: string): Promise<{ error?: string; saved?: boolean }> {
  const { supabase } = await requireLearner();
  if (!validSnapshot(id, version, timezone) || !isUuid(word) || !["recall", "reveal", "acknowledge"].includes(step)
    || (step === "recall" ? !["remembered", "forgot"].includes(String(recall)) : recall !== null)) return { error: "Choose a valid recall step. The first result cannot be changed." };
  const { error } = await supabase.rpc("day0_practice", { p_session: id, p_version: version, p_word: word, p_step: step, p_recall: recall, p_timezone: timezone });
  return error ? storageError(error.code) : { saved: true };
}
export async function finishLearning(id: string, version: number, intervals: unknown, timezone: string): Promise<{ error?: string; completed?: boolean }> {
  const { supabase } = await requireLearner();
  if (!validSnapshot(id, version, timezone) || !validIntervals(intervals)) return { error: "Invalid session timing. Your work is kept." };
  const { error } = await supabase.rpc("complete_learning_session", { p_session: id, p_version: version, p_intervals: intervals, p_timezone: timezone });
  if (error) return storageError(error.code);
  revalidatePath("/"); revalidatePath("/words");
  return { completed: true };
}
