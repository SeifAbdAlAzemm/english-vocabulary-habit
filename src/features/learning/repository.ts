import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LearningWord, Recall } from "./contracts.ts";

export async function loadLearningWords(client: SupabaseClient, owner: string, sessions: string[]): Promise<LearningWord[]> {
  if (!sessions.length) return [];
  const source = await client.from("words").select("id,session_id,target,learn_date,first_sentence").eq("user_id", owner).in("session_id", sessions).order("created_at").order("id");
  if (source.error) throw new Error("Saved learning evidence could not be loaded.");
  if (!source.data.length) return [];
  const ids = source.data.map(w => w.id);
  const [workflows, recalls, schedule] = await Promise.all([
    client.from("coach_workflows").select("day0_word_id,evaluation_call_id,choice_kind,correction_call_id,correction_revealed_at").eq("user_id", owner).eq("purpose", "day0").in("day0_word_id", ids),
    client.from("day0_recalls").select("word_id,recall,attempted_at,actual_date,timezone,timing_class,revealed_at,reveal_date,reveal_timezone,acknowledged_at,acknowledgment_date,acknowledgment_timezone").eq("user_id", owner).in("word_id", ids),
    client.from("review_schedule").select("word_id,checkpoint,due_date,completed").eq("user_id", owner).eq("kind", "milestone").in("word_id", ids).order("due_date"),
  ]);
  if (workflows.error || recalls.error || schedule.error) throw new Error("Feedback and practice evidence could not be loaded. Check the connection and Slice 03 schema.");
  const revealed = (recalls.data ?? []).filter(r => r.revealed_at).map(r => r.word_id);
  const answers = revealed.length ? await client.from("words").select("id,meaning").eq("user_id", owner).in("id", revealed) : { data: [], error: null };
  if (answers.error) throw new Error("Revealed answers could not be loaded.");
  return source.data.map(w => {
    const f = workflows.data.find(f => f.day0_word_id === w.id);
    const recall = recalls.data.find(r => r.word_id === w.id);
    return { ...w, feedback: !f?.evaluation_call_id ? "awaiting_evaluation" : !f.choice_kind ? "awaiting_choice" : !f.correction_call_id ? "awaiting_correction" : !f.correction_revealed_at ? "correction_ready" : "feedback_complete",
      recall: (recall ?? null) as Recall | null, answer: recall?.revealed_at ? answers.data.find(a => a.id === w.id)?.meaning ?? null : null,
      schedule: schedule.data.filter(s => s.word_id === w.id).map(({ checkpoint, due_date, completed }) => ({ checkpoint, due_date, completed })) };
  });
}
