import type { SupabaseClient } from "@supabase/supabase-js";
import type { LearningPilot, ProgressEvidence } from "./contracts.ts";

const projections = {
  words: ["words", "id,session_id,learn_date,created_at", "id"],
  sessions: ["study_sessions", "id,local_date,session_type,planned_words,chosen_words,status,closed_at,created_at,intervals,mvd_path,mvd_targets", "id"],
  obligations: ["review_obligations", "id,word_id,kind,checkpoint,due_date,created_at", "id"],
  attempts: ["review_attempts", "id,session_id,word_id,scheduled_date,recall,attempted_at,actual_date,requires_sentence", "id"],
  productions: ["review_productions", "attempt_id,created_at", "attempt_id"],
  feedback: ["review_feedback", "attempt_id,session_id,acknowledged_at,actual_date", "attempt_id"],
  reveals: ["review_reveals", "attempt_id,revealed_at", "attempt_id"],
  recalls: ["day0_recalls", "word_id,recall,attempted_at,timing_class,acknowledged_at,acknowledgment_date", "word_id"],
  workflows: ["coach_workflows", "id,purpose,day0_word_id,day7_attempt_id,evaluation_call_id,chosen_at,choice_date,correction_revealed_at,reveal_date", "id"],
  assessments: ["coach_results", "id,workflow_id,stage,status,finished_at,score,mode,provider,model,prompt_version,rubric_version,schema_version", "id"],
} as const;

// Use the authenticated user's client (RLS), plus an explicit account filter.
// Paginate every relation; Supabase's default row cap is not an analytics total.
export async function loadProgressEvidence(client: SupabaseClient, owner: string, schemaAvailable = false): Promise<ProgressEvidence> {
  if (!owner) throw new Error("Authenticated owner required.");
  const entries = await Promise.all(Object.entries(projections).map(async ([key, [table, columns, order]]) => {
    const records: unknown[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const response = await client.from(table).select(columns + (key === "words" && schemaAvailable ? ",activity_date" : "")).eq("user_id", owner).order(order).range(offset, offset + pageSize - 1);
      if (response.error || !Array.isArray(response.data)) throw new Error("Progress evidence could not be loaded. Check your connection and database version.");
      records.push(...response.data);
      if (response.data.length < pageSize) break;
    }
    return [key, records];
  }));
  return Object.fromEntries(entries) as ProgressEvidence;
}

export async function loadPilotState(client: SupabaseClient, owner: string) {
  const pilot = await client.from("learning_pilots").select("*").eq("user_id", owner).maybeSingle();
  // A read-only preview works before the separately authorized schema release.
  // Only a confirmed missing relation/schema-cache entry permits that fallback.
  if (pilot.error && ["42P01", "PGRST205"].includes(pilot.error.code)) return { schemaAvailable: false, pilot: null, startAvailable: false };
  if (pilot.error) throw new Error("Pilot state could not be loaded.");
  const flag = await client.rpc("learning_pilot_start_available");
  if (flag.error) throw new Error("Pilot activation availability could not be loaded.");
  return { schemaAvailable: true, pilot: pilot.data as LearningPilot | null, startAvailable: flag.data === true };
}
