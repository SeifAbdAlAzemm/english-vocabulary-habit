import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CoachRepository, Claim, StoredDay0, Workflow, ProductionCheck, Provenance } from "./contracts.ts";
import { disposableMockAllowed } from "./offline-config.ts";
import { pilotAllowed, pilotSelected } from "./pilot-runtime.ts";
import { applicationDisabled, coachTarget, configurationOperation } from "../../lib/supabase/coach-target.ts";
import { dailyAllowance } from "../admin/store.ts";

function localMockEnvironment(fixture: string | null): boolean {
  return disposableMockAllowed({ nodeEnv: process.env.NODE_ENV, enabled: process.env.COACH_OFFLINE_ONLY,
    fixtureId: process.env.COACH_OFFLINE_FIXTURE_ID, credentialPresent: !!process.env.COACH_LOCAL_SERVICE_ROLE_KEY,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL }, fixture);
}

type One<T> = T | T[] | null;
const one = <T,>(value: One<T>): T | null => Array.isArray(value) ? value[0] ?? null : value;
type Day7Source = { id: string; word_id: string; scheduled_date: string | null; words: One<{ target: string }>;
  study_sessions: One<{ id: string; status: string; session_type: string }>; review_productions: One<{ first_sentence: string }> };
type SafeCall = { id: string; stage: "evaluate"; status: string; error_class: string | null; score: 0 | 1 | 2 | null; reason: string | null; hints: string[] | null; issues: NonNullable<StoredDay0["evaluation"]>["issues"] | null } & Omit<Provenance, "engine_version">;

export function createCoachRepository(learner: SupabaseClient, owner: string, source: string, purpose: "day0" | "day7" = "day0"): CoachRepository {
  async function rpc(client: SupabaseClient, name: string, args: Record<string, unknown>) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error("Coach storage operation failed.");
    return data;
  }
  async function load(): Promise<StoredDay0> {
    if (purpose === "day7") {
      const state = await loadDay7();
      return { ...state, feedback_mode: pilotSelected(owner, state.fixture_id) ? "live" : "mock" };
    }
    const state = await rpc(learner, "coach_day0_state", { p_word: source }) as StoredDay0;
    if (!state?.word || state.word.id !== source || !state.session) throw new Error("Owned canonical source unavailable.");
    const live=pilotSelected(owner,state.fixture_id);
    return { ...state, feedback_mode: live ? "live" : "mock", ...(live?{usage:await dailyAllowance(owner)}:{}) };
  }
  async function loadDay7(): Promise<StoredDay0> {
    const result = await learner.from("review_attempts").select("id,word_id,scheduled_date,words(target),study_sessions(id,status,session_type),review_productions(first_sentence)").eq("id", source).eq("user_id", owner).maybeSingle();
    const a = result.data as unknown as Day7Source | null;
    const word = a && one(a.words), session = a && one(a.study_sessions), production = a && one(a.review_productions);
    if (result.error || !a?.scheduled_date || !word || !session || !production) throw new Error("Owned saved Day +7 production required.");
    // A production row (including Extra Practice) is not proof of Day +7 eligibility.
    const eligible = await learner.from("review_obligations").select("id").eq("user_id", owner).eq("word_id", a.word_id).eq("due_date", a.scheduled_date).eq("checkpoint", 7).limit(1);
    if (eligible.error || !eligible.data?.length) throw new Error("Checkpoint-7 obligation required.");
    const [workflow, check, marker] = await Promise.all([
      learner.from("coach_workflows").select("id,evaluation_call_id,correction_call_id,choice_kind,second_sentence,chosen_at,correction_revealed_at").eq("user_id", owner).eq("purpose", "day7").eq("day7_attempt_id", source).maybeSingle(),
      learner.from("production_checks").select("classification,historical,comparison_version,near_confirmed_at").eq("user_id", owner).eq("attempt_id", source).maybeSingle(),
      // Reuse the existing owner-checked word snapshot ONLY to pin the protected
      // fixture marker. Discard Day 0 sentences/results; they never enter this DTO or engine.
      rpc(learner, "coach_day0_state", { p_word: a.word_id }),
    ]);
    if (workflow.error || check.error) throw new Error("Saved Day +7 state unavailable.");
    const w = workflow.data as Workflow | null;
    const calls = w ? await learner.from("coach_results").select("id,stage,status,error_class,score,reason,hints,issues,mode,provider,model,prompt_version,rubric_version,schema_version").eq("workflow_id", w.id).eq("user_id", owner).eq("stage", "evaluate").order("started_at", { ascending: false }).order("id", { ascending: false }) : { data: [], error: null };
    if (calls.error) throw new Error("Saved Day +7 assessment unavailable.");
    const records = (calls.data ?? []) as SafeCall[];
    const accepted = records.find(c => c.id === w?.evaluation_call_id && c.status === "accepted"); const latest = records[0];
    return { word: { id: source, target: word.target, first_sentence: production.first_sentence }, session: { id: session.id, status: session.status, type: session.session_type },
      fixture_id: marker?.fixture_id ?? null, workflow: w, correction: null,
      evaluation: accepted ? { score: accepted.score!, reason: accepted.reason!, hints: accepted.hints!, issues: accepted.issues! } : null,
      provenance: accepted ? { mode: accepted.mode, provider: accepted.provider, model: accepted.model, prompt_version: accepted.prompt_version,
        rubric_version: accepted.rubric_version, schema_version: accepted.schema_version,
        engine_version: null /* Stored in coach_calls; intentionally outside the safe view's column grants. Never infer it from current code. */ } : null,
      transport: latest ? { stage: "evaluate", status: latest.status, error_class: latest.error_class } : null,
      independence: check.data as ProductionCheck | null };
  }
  async function trusted(finishing = false): Promise<SupabaseClient> {
    // Recheck the authenticated source and fixture marker before EVERY privileged
    // operation. The RPC also checks the trusted owner against source/workflow/call.
    const state = await load();
    if (!finishing && !await providerAllowed(state)) throw new Error("Approved provider configuration unavailable.");
    await configurationOperation(owner);
    const target=coachTarget();
    return createClient(target.origin, target.credential, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  async function providerAllowed(state:StoredDay0):Promise<boolean>{
    try {
      if(applicationDisabled() || !localMockEnvironment(state.fixture_id) && !pilotAllowed(owner,state.fixture_id))return false;
      const s=await configurationOperation(owner);
      return !s.emergency_disabled && (localMockEnvironment(state.fixture_id)
        ? s.runtime_profile==="mock_v1" && s.mock_enabled
        : s.runtime_profile==="free_v1" && s.live_approved && s.configuration?.route!==null);
    } catch {return false;}
  }
  return {
    load, providerAllowed,
    prepareEvaluation: purpose === "day7" ? async () => {
      if (!(await load()).independence) await rpc(await trusted(), "annotate_production", { p_user: owner, p_attempt: source });
    } : undefined,
    open: async () => await rpc(await trusted(), "coach_open", { p_user: owner, p_purpose: purpose, p_source: source }) as string,
    claim: async (workflow, stage, key, timezone) => {
      if (purpose === "day7" && stage !== "evaluate") throw new Error("Day +7 has no correction stage.");
      return await rpc(await trusted(), "coach_claim", { p_user: owner, p_workflow: workflow, p_stage: stage, p_key: key, p_timezone: timezone }) as Claim;
    },
    authorizeDispatch: async call => {
      if(applicationDisabled())throw new Error("Application emergency disable is set.");
      await trusted();
      const r=await configurationOperation(owner,"coach_dispatch_check",{p_call:call.call_id,p_token:call.lease_token});
      if(applicationDisabled() || r?.allowed!==true) throw new Error("Dispatch denied or already consumed.");
    },
    finish: async (call, result, error, usage = {}) => {
      await rpc(await trusted(true), "coach_finish", { p_user: owner, p_call: call.call_id, p_token: call.lease_token,
        p_result: result, p_error: error ?? null, p_usage: usage });
    },
    choose: async (workflow, key, choice, timezone) => {
      if (purpose !== "day0") throw new Error("Day +7 has no learner-choice stage.");
      await rpc(learner, "coach_choose", { p_workflow: workflow, p_key: key, p_kind: choice.kind,
        p_sentence: choice.kind === "second_attempt" ? choice.second_sentence : null, p_timezone: timezone });
    },
    reveal: async (workflow, timezone) => {
      if (purpose !== "day0") throw new Error("Day +7 has no correction reveal.");
      await rpc(learner, "coach_reveal", { p_workflow: workflow, p_timezone: timezone });
    },
  };
}
