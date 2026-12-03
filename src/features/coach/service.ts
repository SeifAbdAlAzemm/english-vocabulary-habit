import type { CoachEngine, CoachResult, Correction, Evaluation, Operation } from "./engine/contracts.ts";
import { OFFLINE_CONFIG, PROMPT_VERSIONS, VERSIONS, validConfig } from "./engine/config.ts";
import { FAKE_PROVENANCE } from "./engine/fake.ts";
import { diagnostic, logCoachDiagnostic } from "./engine/diagnostics.ts";
import { FREE_PILOT } from "./pilot-config.ts";
import { validFreeModel, validProviderTag } from "./route-selection.ts";
import { day0View, learnerChoice } from "./contracts.ts";
import type { Claim, ClaimConfig, CoachNotice, CoachRepository, Day0Request, Day0Response, Day7Request, Day7Response, StoredDay0, ProductionCheck } from "./contracts.ts";

type EngineFactory = (config: Pick<ClaimConfig, "timeout_ms" | "max_output_tokens">, provenance: ClaimConfig, beforeDispatch: () => Promise<void>) => CoachEngine;
function notice(code: string, mode: "mock" | "live" = "mock"): CoachNotice {
  const messages: Record<string, string> = {
    configuration_missing: mode === "live" ? "AI feedback is unavailable: the approved local pilot configuration is disabled, expired or unavailable. Your evidence is saved."
      : "Mock feedback is unavailable: local test configuration or an exact fixture is missing. Your evidence is saved.",
    in_progress: "Feedback is already in progress. Refresh the saved status or retry after the lease expires.",
    budget_exhausted: mode==="live" ? "The daily application allowance or stage-attempt limit has been reached. Your evidence is saved. Daily usage resets at 00:00 UTC; provider rate limits are separate." : "The feedback request allowance has been reached. Your evidence is saved.",
    invalid_transition: "Complete the preceding learner step first.", choice_conflict: "A learner choice is already saved. Reload to continue from that choice.",
    commit_failed: "Feedback could not be confirmed as saved. Refresh before retrying; no unsaved assessment is shown.",
    storage_unavailable: "Saved coach state could not be loaded. Your original sentence is preserved; check the connection and schema.",
    timeout: "Feedback timed out. Your evidence is saved.", rate_limited: "Feedback was rate limited. Your evidence is saved.",
    refusal: "The provider declined this request. Your evidence is saved.", invalid_output: "Feedback did not meet the output contract. No assessment was accepted.",
    incomplete: "Feedback was incomplete. Your evidence is saved.", provider_unavailable: "Feedback is temporarily unavailable. Your evidence is saved.",
  };
  return { code, message: messages[code] ?? "Feedback is pending. Your evidence is saved.", retryable: !["invalid_transition", "choice_conflict", "budget_exhausted"].includes(code) };
}
function configured(config: ClaimConfig | undefined, operation: Operation): config is ClaimConfig {
  return !!config && (config.mode === "mock" && config.provider === FAKE_PROVENANCE.provider && config.model === FAKE_PROVENANCE.model
    || config.mode === "live" && config.provider.startsWith("openrouter/") && validProviderTag(config.provider.slice(11)) && validFreeModel(config.model)
      && config.timeout_ms === FREE_PILOT.timeout_ms && config.max_output_tokens === FREE_PILOT.max_output_tokens)
    && config.engine_version === VERSIONS.engine && config.prompt_version === PROMPT_VERSIONS[operation]
    && config.rubric_version === VERSIONS.rubric && config.schema_version === VERSIONS.schema
    && validConfig({ ...OFFLINE_CONFIG, timeout_ms: config.timeout_ms, max_output_tokens: config.max_output_tokens });
}

// Pure orchestration seam for deterministic failure tests; auth and all DB capabilities
// belong to the bound server repository. Every response is rebuilt from committed state.
type InternalResponse = Day0Response & { independence?: ProductionCheck | null };
async function runCoach(repo: CoachRepository, request: Day0Request, engine: EngineFactory, purpose: "day0" | "day7"): Promise<InternalResponse> {
  if (purpose === "day7" && request.operation !== "load" && request.operation !== "evaluate") return { state: null, notice: notice("invalid_transition") };
  let state: StoredDay0;
  try { state = await repo.load(); } catch { return { state: null, notice: notice("storage_unavailable") }; }
  const answer = (code?: string): InternalResponse => ({ state: day0View(state), notice: code ? notice(code, state.provenance?.mode ?? state.feedback_mode) : null, independence: state.independence });
  if (request.operation === "load") return answer();
  if (request.operation === "choose") {
    if (!state.workflow?.evaluation_call_id || !state.evaluation) return answer("invalid_transition");
    if (request.choice.kind === "no_correction_needed" && state.evaluation.score !== 2) return answer("invalid_transition");
    const matches = () => {
      const saved = learnerChoice(state);
      return saved?.kind === request.choice.kind && (saved.kind !== "second_attempt"
        || (request.choice.kind === "second_attempt" && saved.second_sentence === request.choice.second_sentence));
    };
    if (state.workflow.choice_kind) return matches() ? answer() : answer("choice_conflict");
    try { await repo.choose(state.workflow.id, request.key, request.choice, request.timezone); state = await repo.load(); return answer(); }
    catch { try { state = await repo.load(); } catch {} return answer(matches() ? undefined : state.workflow?.choice_kind ? "choice_conflict" : "invalid_transition"); }
  }
  if (request.operation === "reveal") {
    if (!state.workflow?.correction_call_id) return answer("invalid_transition");
    try { await repo.reveal(state.workflow.id, request.timezone); state = await repo.load(); return answer(); }
    catch { try { state = await repo.load(); } catch {} return answer(state.workflow?.correction_revealed_at ? undefined : "storage_unavailable"); }
  }
  const operation = request.operation;
  const accepted = () => operation === "evaluate" ? state.workflow?.evaluation_call_id : state.workflow?.correction_call_id;
  if (accepted()) return answer();
  if (operation === "correct" && (!state.evaluation || !learnerChoice(state))) return answer("invalid_transition");
  if (!await repo.providerAllowed(state)) return answer("configuration_missing");
  let claim: Claim | undefined;
  try {
    if (operation === "evaluate") await repo.prepareEvaluation?.();
    const workflow = state.workflow?.id ?? await repo.open();
    claim = await repo.claim(workflow, operation, request.key, request.timezone);
    if (claim.status !== "claimed") {
      state = await repo.load();
      if (accepted()) return answer();
      return answer(["in_progress", "running"].includes(claim.status) ? "in_progress" : claim.status);
    }
    if (!claim.call_id || !claim.lease_token || !configured(claim.configuration, operation)) {
      if (claim.configuration?.mode === "live") console.warn('COACH_PROVIDER_FAILURE {"classification":"configuration_missing","provider_code":"claim_configuration"}');
      await repo.finish(claim, null, "configuration_missing"); state = await repo.load(); return answer("configuration_missing");
    }
    // Load persisted context again after claiming. No transaction spans engine I/O.
    state = await repo.load();
    const input = { purpose, target_word: state.word.target, first_sentence: state.word.first_sentence };
    const coach = engine({ timeout_ms: claim.configuration.timeout_ms, max_output_tokens: claim.configuration.max_output_tokens }, claim.configuration, async () => {
      if (!repo.authorizeDispatch) throw new Error("Dispatch authorization unavailable.");
      await repo.authorizeDispatch(claim!);
    });
    const result: CoachResult<Evaluation | Correction> = operation === "evaluate" ? await coach.evaluate(input)
      : await coach.correct({ ...input, purpose: "day0", accepted_evaluation: state.evaluation!, learner_choice: learnerChoice(state)! });
    if (!result.ok) {
      logCoachDiagnostic(operation, purpose, result.error.diagnostic);
      const code = result.error.code === "invalid_input" ? "invalid_output" : result.error.code;
      await repo.finish(claim, null, code, { ...(result.meta.request_id ? { request_id: result.meta.request_id } : {}), ...result.meta.usage }); state = await repo.load(); return answer(code);
    }
    const meta = result.meta;
    if (meta.operation !== operation || meta.mode !== claim.configuration.mode || meta.provider !== claim.configuration.provider || meta.model !== claim.configuration.model
      || meta.engine_version !== claim.configuration.engine_version || meta.prompt_version !== claim.configuration.prompt_version
      || meta.rubric_version !== claim.configuration.rubric_version || meta.schema_version !== claim.configuration.schema_version) {
      logCoachDiagnostic(operation, purpose, diagnostic("semantic_validation", "acceptance", "provenance_mismatch"));
      await repo.finish(claim, null, "invalid_output"); state = await repo.load(); return answer("invalid_output");
    }
    await repo.finish(claim, result.data, undefined, { ...(meta.request_id ? { request_id: meta.request_id } : {}), ...meta.usage });
    state = await repo.load();
    return accepted() ? answer() : answer("commit_failed");
  } catch {
    // A lost commit response is resolved by reading first. Never return the engine's
    // uncommitted output or retry the provider within this action.
    try {
      state = await repo.load();
      if (accepted()) return answer();
      if (claim?.status === "claimed") { try { await repo.finish(claim, null, "commit_failed"); } catch {} state = await repo.load(); }
    } catch {}
    return answer("commit_failed");
  }
}

export async function runDay0(repo: CoachRepository, request: Day0Request, engine: EngineFactory): Promise<Day0Response> {
  const result = await runCoach(repo, request, engine, "day0");
  return { state: result.state, notice: result.notice };
}

export async function runDay7(repo: CoachRepository, request: Day7Request, engine: EngineFactory): Promise<Day7Response> {
  const result = await runCoach(repo, request, engine, "day7");
  if (!result.state) return { state: null, notice: result.notice };
  return { state: { stage: result.state.evaluation ? "evaluated" : "awaiting_evaluation", evaluation: result.state.evaluation,
    provenance: result.state.provenance, transport: result.state.transport, independence: result.independence ?? null, historical: result.state.historical,
    feedback_mode: result.state.feedback_mode }, notice: result.notice };
}
