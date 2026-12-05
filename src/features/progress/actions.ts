"use server";

import { revalidatePath } from "next/cache";
import { requireLearner } from "@/lib/supabase/server";
import { localDate } from "@/lib/model";
import { loadPilotState } from "./repository";

function validTimezone(timezone: string) {
  try { return typeof timezone === "string" && timezone.length <= 100 && !!new Intl.DateTimeFormat("en", { timeZone: timezone }).format(); } catch { return false; }
}

export async function startLearningPilot(timezone: string) {
  const { supabase } = await requireLearner();
  if (!validTimezone(timezone)) return { error: "Choose a valid reporting timezone." };
  const result = await supabase.rpc("start_learning_pilot", { p_timezone: timezone });
  if (result.error) return { error: "Pilot start was not confirmed. Activation must be operationally enabled, and a pilot can start only once. Reload to check saved state." };
  revalidatePath("/progress"); revalidatePath("/");
  return { saved: true };
}

export async function decideLearningPlan(decision: "adopt" | "stay", timezone: string, manageable: boolean | null, sufficient: boolean | null) {
  const { supabase, user } = await requireLearner();
  if (!validTimezone(timezone) || !["adopt", "stay"].includes(decision) || typeof manageable !== "boolean" || typeof sufficient !== "boolean") return { error: "Record both judgments and an explicit plan choice." };
  const state = await loadPilotState(supabase, user.id);
  const pilot = state.pilot;
  if (!pilot || Date.now() < Date.parse(pilot.cutoff_at)) return { error: "A completed pilot is required." };
  if (decision === "adopt" && (!manageable || !sufficient)) return { error: "Adoption requires affirmative judgments about manageable time and sufficient evidence." };
  const result = await supabase.rpc("decide_learning_plan", { p_decision: decision, p_timezone: timezone, p_manageable: manageable, p_sufficient: sufficient });
  if (result.error) return { error: "Plan choice was not confirmed. A conflicting choice may already be saved. Reload to check the unchanged history." };
  revalidatePath("/progress"); revalidatePath("/"); revalidatePath("/session");
  return { saved: true };
}

export async function currentLearningPlan(timezone: string) {
  const { supabase, user } = await requireLearner();
  if (!validTimezone(timezone)) throw new Error("Valid learner timezone required.");
  const { pilot } = await loadPilotState(supabase, user.id);
  const date = localDate(new Date(), timezone);
  return { date, words: pilot?.effective_date && pilot.effective_date <= date ? pilot.next_words! : 2 };
}
