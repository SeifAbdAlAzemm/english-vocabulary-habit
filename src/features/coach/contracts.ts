import type { Correction, Evaluation, LearnerChoice, Operation } from "./engine/contracts.ts";
import type { DailyAllowance } from "../admin/usage.ts";

export type Day0Request = { operation: "load" } | { operation: "evaluate" | "correct"; key: string; timezone: string }
  | { operation: "choose"; key: string; timezone: string; choice: LearnerChoice } | { operation: "reveal"; timezone: string };
export type Workflow = { id: string; evaluation_call_id: string | null; correction_call_id: string | null;
  choice_kind: LearnerChoice["kind"] | null; second_sentence: string | null; chosen_at: string | null; correction_revealed_at: string | null };
export type Provenance = { mode: "mock" | "live"; provider: string; model: string; prompt_version: string; rubric_version: string; schema_version: string; engine_version: string | null };
export type StoredDay0 = { word: { id: string; target: string; first_sentence: string }; session: { id: string; status: string; type: string };
  fixture_id: string | null; workflow: Workflow | null; evaluation: Evaluation | null; correction: Correction | null; provenance: Provenance | null;
  transport: { stage: Operation; status: string; error_class: string | null } | null; independence?: ProductionCheck | null; feedback_mode?: "mock" | "live"; usage?: DailyAllowance };
export type ClaimConfig = Provenance & { timeout_ms: number; max_output_tokens: number };
export type Claim = { status: string; call_id?: string; lease_token?: string; configuration?: ClaimConfig };
export type CoachNotice = { code: string; message: string; retryable: boolean };
export type Day0View = { stage: "awaiting_evaluation" | "awaiting_choice" | "awaiting_correction" | "correction_ready" | "feedback_complete";
  evaluation: Evaluation | null; choice: LearnerChoice | null; correction: Correction | null; revealed_at: string | null;
  provenance: Provenance | null; transport: StoredDay0["transport"]; historical: boolean; feedback_mode?: "mock" | "live"; usage?: DailyAllowance };
export type Day0Response = { state: Day0View | null; notice: CoachNotice | null };
export type ProductionCheck = { classification: "exact" | "normalized" | "near" | "no_match" | "invalid"; historical: boolean; comparison_version: number; near_confirmed_at: string | null };
export type Day7Request = { operation: "load" } | { operation: "evaluate"; key: string; timezone: string };
export type Day7Response = { state: { stage: "awaiting_evaluation" | "evaluated"; evaluation: Evaluation | null;
  provenance: Provenance | null; transport: StoredDay0["transport"]; independence: ProductionCheck | null; historical: boolean; feedback_mode?: "mock" | "live" } | null; notice: CoachNotice | null };
export interface CoachRepository {
  load(): Promise<StoredDay0>;
  providerAllowed(state: StoredDay0): boolean | Promise<boolean>;
  prepareEvaluation?(): Promise<void>;
  open(): Promise<string>;
  claim(workflow: string, stage: Operation, key: string, timezone: string): Promise<Claim>;
  authorizeDispatch?(call: Claim): Promise<void>;
  finish(call: Claim, result: Evaluation | Correction | null, error?: string, usage?: { request_id?: string; input_tokens?: number; output_tokens?: number }): Promise<void>;
  choose(workflow: string, key: string, choice: LearnerChoice, timezone: string): Promise<void>;
  reveal(workflow: string, timezone: string): Promise<void>;
}

const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export function parseDay7Request(attempt: unknown, value: unknown): Day7Request {
  const parsed = parseDay0Request(attempt, value);
  if (parsed.operation !== "load" && parsed.operation !== "evaluate") throw new Error("Day +7 supports evaluation only.");
  return parsed.operation === "load" ? { operation: "load" } : { operation: "evaluate", key: parsed.key, timezone: parsed.timezone };
}

export function parseDay0Request(word: unknown, value: unknown): Day0Request {
  if (!uuid(word) || !value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid coach request.");
  const data = value as Record<string, unknown>;
  const operation = data.operation;
  const allowed = operation === "load" ? ["operation"] : operation === "reveal" ? ["operation", "timezone"]
    : operation === "choose" ? ["operation", "key", "timezone", "choice"] : ["operation", "key", "timezone"];
  if (!["load", "evaluate", "choose", "correct", "reveal"].includes(String(operation)) || Object.keys(data).some(key => !allowed.includes(key))
    || allowed.some(key => !Object.hasOwn(data, key))) throw new Error("Invalid coach request.");
  if (operation !== "load") {
    if (typeof data.timezone !== "string" || data.timezone.length > 100) throw new Error("Invalid timezone.");
    new Intl.DateTimeFormat("en", { timeZone: data.timezone }).format();
    if (operation !== "reveal" && !uuid(data.key)) throw new Error("Invalid request key.");
  }
  if (operation === "choose") {
    const choice = data.choice as Record<string, unknown> | null;
    if (!choice || typeof choice !== "object" || Array.isArray(choice) || !["second_attempt", "cant_correct", "no_correction_needed"].includes(String(choice.kind))) throw new Error("Choose a learner step.");
    const keys = choice.kind === "second_attempt" ? ["kind", "second_sentence"] : ["kind"];
    if (Object.keys(choice).some(key => !keys.includes(key)) || keys.some(key => !Object.hasOwn(choice, key))
      || (choice.kind === "second_attempt" && (typeof choice.second_sentence !== "string" || !choice.second_sentence.trim() || [...choice.second_sentence].length > 5000))) throw new Error("Check the independent second sentence.");
  }
  return data as Day0Request;
}

export function learnerChoice(state: StoredDay0): LearnerChoice | null {
  const w = state.workflow;
  return !w?.choice_kind ? null : w.choice_kind === "second_attempt" ? { kind: "second_attempt", second_sentence: w.second_sentence! } : { kind: w.choice_kind };
}
export function day0View(state: StoredDay0): Day0View {
  const w = state.workflow;
  const stage = !w?.evaluation_call_id ? "awaiting_evaluation" : !w.choice_kind ? "awaiting_choice" : !w.correction_call_id ? "awaiting_correction"
    : !w.correction_revealed_at ? "correction_ready" : "feedback_complete";
  return { stage, evaluation: state.evaluation, choice: learnerChoice(state), correction: w?.correction_revealed_at ? state.correction : null,
    revealed_at: w?.correction_revealed_at ?? null, provenance: state.provenance, transport: state.transport, historical: state.session.status !== "draft",
    feedback_mode: state.provenance?.mode ?? state.feedback_mode ?? "mock", ...(state.usage?{usage:state.usage}:{}) };
}
