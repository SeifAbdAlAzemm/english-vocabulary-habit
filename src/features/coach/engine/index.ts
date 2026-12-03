import { ContractError, PROVIDER_FAILURES, ProviderFailure, correctionSchema, evaluationSchema, provenanceSchema, replySchema } from "./contracts.ts";
import type { CallMetadata, CallStructured, CoachEngine, CoachError, CoachErrorCode, CoachResult, CorrectionInput, EvaluationInput, Operation, StructuredRequest, FailureDiagnostic } from "./contracts.ts";
import { diagnostic, sanitizeDiagnostic, validationDiagnostic } from "./diagnostics.ts";
import { OFFLINE_CONFIG, PROMPT_VERSIONS, VERSIONS, validConfig } from "./config.ts";
import type { EngineConfig } from "./config.ts";
import { callStructured as unavailableProvider } from "./llm.ts";
import { EVALUATE_V1 } from "./prompts/evaluate.v1.ts";
import { CORRECT_V1 } from "./prompts/correct.v1.ts";
import { parseCorrection, parseCorrectionInput, parseEvaluation, parseEvaluationInput } from "./validate.ts";

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function freeze<T>(value: T): T {
  if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function error(code: CoachErrorCode): CoachError {
  const messages: Record<CoachErrorCode, string> = {
    invalid_input: "Check the linguistic input and explicit learner choice.", timeout: "Feedback timed out.", rate_limited: "The provider request limit was reached.",
    provider_unavailable: "Feedback is temporarily unavailable.", refusal: "The provider declined this request.", incomplete: "The provider response was incomplete.",
    invalid_output: "The response did not meet the feedback contract.", configuration_missing: "No approved structured provider is configured.",
  };
  return { code, message: messages[code], retryable: ["timeout", "rate_limited", "provider_unavailable", "incomplete", "invalid_output"].includes(code) };
}
function classify(caught: unknown): CoachErrorCode {
  if (caught instanceof ProviderFailure && PROVIDER_FAILURES.includes(caught.code)) return caught.code;
  if (caught instanceof ContractError || caught instanceof SyntaxError) return "invalid_output";
  if (caught && typeof caught === "object") {
    const status = (caught as { status?: unknown }).status;
    if (status === 429) return "rate_limited";
    if ((caught as { name?: unknown }).name === "AbortError") return "timeout";
  }
  return "provider_unavailable";
}

export function createCoachEngine(provider: CallStructured = unavailableProvider, options: Partial<EngineConfig> = {}): CoachEngine {
  const config = { ...OFFLINE_CONFIG, ...options };
  async function operate<I extends EvaluationInput | CorrectionInput, T>(operation: Operation, raw: I, parseInput: (value: unknown) => I, parseOutput: (value: unknown, input: I) => T): Promise<CoachResult<T>> {
    const started = performance.now();
    const meta: CallMetadata = { operation, engine_version: VERSIONS.engine, prompt_version: PROMPT_VERSIONS[operation], rubric_version: VERSIONS.rubric,
      schema_version: VERSIONS.schema, mode: "unconfigured", provider: null, model: null, provider_attempts: 0, latency_ms: 0 };
    const fail = (code: CoachErrorCode, detail?: FailureDiagnostic): CoachResult<T> => ({ ok: false, error: { ...error(code), ...(detail ? { diagnostic: sanitizeDiagnostic(detail) } : {}) }, meta: { ...meta, latency_ms: Math.max(0, performance.now() - started) } });
    if (!validConfig(config)) return fail("configuration_missing");
    let input: I;
    try { input = clone(parseInput(raw)); } catch (caught) { return fail("invalid_input", validationDiagnostic(caught, "input")); }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // No application IDs, extra browser fields or unrelated data survive the
      // strict input schema. Learner content is never interpolated into instructions.
      const request: StructuredRequest = { operation, schema_name: operation === "evaluate" ? "coach_evaluation_v1" : "coach_correction_v1",
        schema: freeze(clone(operation === "evaluate" ? evaluationSchema.json : correctionSchema.json)),
        instructions: operation === "evaluate" ? EVALUATE_V1 : CORRECT_V1,
        input_json: JSON.stringify(input), max_output_tokens: config.max_output_tokens, signal: controller.signal };
      Object.freeze(request);
      meta.provider_attempts = 1;
      const rawReply = await Promise.race([
        Promise.resolve().then(() => provider(request)),
        new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new ProviderFailure("timeout")); }, config.timeout_ms); }),
      ]);
      let reply;
      try { reply = replySchema.parse(rawReply); } catch (caught) { return fail("invalid_output", validationDiagnostic(caught, "reply")); }
      if (reply.provenance) Object.assign(meta, clone(reply.provenance));
      if (reply.status !== "completed") return fail(reply.status);
      let data: T;
      try {
        let output = reply.output;
        if (typeof output === "string") {
          if (output.length > config.max_response_characters) return fail("invalid_output", diagnostic("schema_validation", "output", "response_size", "$.output"));
          output = JSON.parse(output);
        }
        data = clone(parseOutput(output, input));
        if (JSON.stringify(data).length > config.max_response_characters) return fail("invalid_output", diagnostic("schema_validation", "output", "response_size", "$.output"));
      } catch (caught) { return fail("invalid_output", validationDiagnostic(caught, "output")); }
      return { ok: true, data, meta: { ...meta, latency_ms: Math.max(0, performance.now() - started) } };
    } catch (caught) {
      if (caught instanceof ProviderFailure && caught.provenance) {
        try { Object.assign(meta, clone(provenanceSchema.parse(caught.provenance))); } catch (invalid) { return fail("invalid_output", validationDiagnostic(invalid, "provenance")); }
      }
      return fail(controller.signal.aborted ? "timeout" : classify(caught), validationDiagnostic(caught, "provider"));
    }
    finally { if (timer !== undefined) clearTimeout(timer); }
  }
  return {
    evaluate: input => operate("evaluate", input, parseEvaluationInput, parseEvaluation),
    correct: input => operate("correct", input, parseCorrectionInput, parseCorrection),
  };
}
const unconfiguredEngine = createCoachEngine();
export const evaluate: CoachEngine["evaluate"] = input => unconfiguredEngine.evaluate(input);
export const correct: CoachEngine["correct"] = input => unconfiguredEngine.correct(input);
export type { CoachEngine, EvaluationInput, Evaluation, CorrectionInput, Correction, LearnerChoice, CoachResult, CallStructured } from "./contracts.ts";
