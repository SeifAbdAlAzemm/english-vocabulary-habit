"use server";

import { requireLearner } from "@/lib/supabase/server";
import { parseDay0Request, parseDay7Request } from "./contracts.ts";
import type { Day0Response, Day7Response } from "./contracts.ts";
import { createCoachRepository } from "./repository.ts";
import { runDay0, runDay7 } from "./service.ts";
import { configuredCoachEngine } from "./pilot-runtime.ts";

export async function day0CoachAction(word: string, input: unknown): Promise<Day0Response> {
  const { supabase, user } = await requireLearner();
  let request;
  try { request = parseDay0Request(word, input); }
  catch { return { state: null, notice: { code: "invalid_request", message: "Check the coach request and learner choice.", retryable: false } }; }
  return runDay0(createCoachRepository(supabase, user.id, word), request,
    configuredCoachEngine(user.id, "day0"));
}

export async function day7CoachAction(attempt: string, input: unknown): Promise<Day7Response> {
  const { supabase, user } = await requireLearner();
  let request;
  try { request = parseDay7Request(attempt, input); }
  catch { return { state: null, notice: { code: "invalid_request", message: "Day +7 supports saved-production evaluation only.", retryable: false } }; }
  return runDay7(createCoachRepository(supabase, user.id, attempt, "day7"), request,
    configuredCoachEngine(user.id, "day7"));
}
