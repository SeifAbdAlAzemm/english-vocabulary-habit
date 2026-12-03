export const ISSUE_TAGS = Object.freeze(["meaning", "missing_target", "part_of_speech", "collocation", "grammar", "naturalness", "ambiguous"] as const);
export type IssueTag = typeof ISSUE_TAGS[number];
export type Operation = "evaluate" | "correct";
export type LinguisticContext = { meaning?: string; part_of_speech?: "noun" | "verb" | "adjective" | "adverb" | "other"; source_example?: string };
export type EvaluationInput = { purpose: "day0" | "day7"; target_word: string; first_sentence: string; context?: LinguisticContext };
export type Evaluation = { score: 0 | 1 | 2; reason: string; hints: string[]; issues: IssueTag[] };
export type LearnerChoice = { kind: "second_attempt"; second_sentence: string } | { kind: "cant_correct" | "no_correction_needed" };
export type CorrectionInput = { purpose: "day0"; target_word: string; first_sentence: string; context?: LinguisticContext; accepted_evaluation: Evaluation; learner_choice: LearnerChoice };
export type Correction = { corrected_version: string; explanation: string; pattern?: string; alternative?: string };

export const PROVIDER_FAILURES = Object.freeze(["timeout", "rate_limited", "provider_unavailable", "refusal", "incomplete", "invalid_output", "configuration_missing"] as const);
export type ProviderFailureCode = typeof PROVIDER_FAILURES[number];
export type CoachErrorCode = ProviderFailureCode | "invalid_input";
export type FailureDiagnostic = {
  category: "json_parse" | "schema_validation" | "semantic_validation" | "safety_validation" | "provider";
  phase: "input" | "reply" | "output" | "provider" | "provenance" | "acceptance";
  issues: { rule: string; path: string }[];
  http_status?: number;
  rate_limit?: { retry_after_seconds?: number; request_limit?: number; remaining_requests?: number; reset_after_seconds?: number };
};
export type CoachError = { code: CoachErrorCode; message: string; retryable: boolean; diagnostic?: FailureDiagnostic };
export type Usage = { input_tokens: number; output_tokens: number };
// Provider selection is explicit and external to the pure engine.
export type ProviderProvenance = { mode: "mock" | "live"; provider: string; model: string; request_id?: string; usage?: Usage };
export type CallMetadata = {
  operation: Operation; engine_version: string; prompt_version: string; rubric_version: string; schema_version: string;
  mode: "mock" | "live" | "unconfigured"; provider: string | null; model: string | null;
  provider_attempts: 0 | 1; latency_ms: number; request_id?: string; usage?: Usage;
};
export type CoachResult<T> = { ok: true; data: T; meta: CallMetadata } | { ok: false; error: CoachError; meta: CallMetadata };
export interface CoachEngine {
  evaluate(input: EvaluationInput): Promise<CoachResult<Evaluation>>;
  correct(input: CorrectionInput): Promise<CoachResult<Correction>>;
}

// The small schema vocabulary is shared by runtime validation and the structured
// request. No second, divergent hand-written validator for output field shapes.
export type JsonSchema = boolean | Readonly<{
  type?: "object" | "array" | "string" | "integer";
  properties?: Readonly<Record<string, JsonSchema>>; required?: readonly string[]; additionalProperties?: false;
  items?: JsonSchema; minItems?: number; maxItems?: number; uniqueItems?: true;
  minLength?: number; maxLength?: number; minimum?: number; maximum?: number;
  enum?: readonly (string | number)[]; anyOf?: readonly JsonSchema[];
}>;
export type SchemaIssue = { path: string; rule: string };
export type RuntimeSchema<T> = Readonly<{ json: JsonSchema; parse(value: unknown): T }>;
export class ContractError extends Error {
  readonly issues: SchemaIssue[];
  constructor(issues: SchemaIssue[]) { super("Value does not match the coach contract."); this.name = "ContractError"; this.issues = issues; }
}
export class ProviderFailure extends Error {
  readonly code: ProviderFailureCode;
  readonly provenance?: ProviderProvenance;
  readonly diagnostic?: FailureDiagnostic;
  constructor(code: ProviderFailureCode, provenance?: ProviderProvenance, diagnostic?: FailureDiagnostic) { super("Structured provider operation failed."); this.name = "ProviderFailure"; this.code = code; this.provenance = provenance; this.diagnostic = diagnostic; }
}

function inspect(schema: JsonSchema, value: unknown, path = "$", depth = 0): SchemaIssue[] {
  const issue = (rule: string) => [{ path, rule }];
  if (depth > 12) return issue("depth");
  if (schema === true) return [];
  if (schema === false) return issue("forbidden");
  if (schema.anyOf && !schema.anyOf.some(candidate => inspect(candidate, value, path, depth + 1).length === 0)) return issue("anyOf");
  if (schema.enum && !schema.enum.includes(value as string | number)) return issue("enum");
  if (schema.type === "string") {
    if (typeof value !== "string") return issue("string");
    if (!value.trim() || [...value].length < (schema.minLength ?? 0) || [...value].length > (schema.maxLength ?? Infinity)) return issue("stringLength");
  }
  if (schema.type === "integer" && (typeof value !== "number" || !Number.isSafeInteger(value) || value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity))) return issue("integer");
  if (schema.type === "array") {
    if (!Array.isArray(value)) return issue("array");
    if (value.length < (schema.minItems ?? 0) || value.length > (schema.maxItems ?? Infinity)) return issue("arrayLength");
    if (schema.uniqueItems && new Set(value).size !== value.length) return issue("uniqueItems");
    return value.flatMap((item, index) => inspect(schema.items ?? true, item, `${path}[${index}]`, depth + 1));
  }
  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return issue("object");
    const record = value as Record<string, unknown>;
    const properties = schema.properties ?? {};
    if (schema.additionalProperties === false && Object.keys(record).some(key => !Object.hasOwn(properties, key))) return issue("additionalProperties");
    const missing = (schema.required ?? []).filter(key => !Object.hasOwn(record, key));
    if (missing.length) return missing.map(key => ({ path: `${path}.${key}`, rule: "required" }));
    return Object.entries(properties).flatMap(([key, child]) => Object.hasOwn(record, key) ? inspect(child, record[key], `${path}.${key}`, depth + 1) : []);
  }
  return [];
}
export function runtimeSchema<T>(json: JsonSchema): RuntimeSchema<T> {
  function freeze(value: unknown): void {
    if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); }
  }
  freeze(json);
  return Object.freeze({ json, parse(value: unknown) { const issues = inspect(json, value); if (issues.length) throw new ContractError(issues); return value as T; } });
}
const text = (maxLength: number): JsonSchema => ({ type: "string", minLength: 1, maxLength });
const object = (properties: Record<string, JsonSchema>, required = Object.keys(properties)): JsonSchema => ({ type: "object", properties, required, additionalProperties: false });
const context = object({ meaning: text(5000), part_of_speech: { type: "string", enum: ["noun", "verb", "adjective", "adverb", "other"] }, source_example: text(5000) }, []);
const evaluationJson = object({ score: { type: "integer", enum: [0, 1, 2] }, reason: text(600), hints: { type: "array", items: text(240), maxItems: 2 }, issues: { type: "array", items: { type: "string", enum: ISSUE_TAGS }, maxItems: 7, uniqueItems: true } });
const common = { target_word: text(100), first_sentence: text(5000), context };
export const evaluationInputSchema = runtimeSchema<EvaluationInput>(object({ ...common, purpose: { type: "string", enum: ["day0", "day7"] } }, ["purpose", "target_word", "first_sentence"]));
export const evaluationSchema = runtimeSchema<Evaluation>(evaluationJson);
export const correctionInputSchema = runtimeSchema<CorrectionInput>(object({ ...common, purpose: { type: "string", enum: ["day0"] }, accepted_evaluation: evaluationJson,
  learner_choice: { anyOf: [object({ kind: { type: "string", enum: ["second_attempt"] }, second_sentence: text(5000) }), object({ kind: { type: "string", enum: ["cant_correct", "no_correction_needed"] } })] } },
  ["purpose", "target_word", "first_sentence", "accepted_evaluation", "learner_choice"]));
export const correctionSchema = runtimeSchema<Correction>(object({ corrected_version: text(5000), explanation: text(1200), pattern: text(600), alternative: text(5000) }, ["corrected_version", "explanation"]));
export const provenanceSchema = runtimeSchema<ProviderProvenance>(object({ mode: { type: "string", enum: ["mock", "live"] }, provider: text(100), model: text(150), request_id: text(200), usage: object({ input_tokens: { type: "integer", minimum: 0, maximum: 1_000_000_000 }, output_tokens: { type: "integer", minimum: 0, maximum: 1_000_000_000 } }) }, ["mode", "provider", "model"]));

export type StructuredRequest = {
  operation: Operation; schema_name: string; schema: JsonSchema; instructions: string; input_json: string;
  max_output_tokens: number; signal: AbortSignal;
};
export type StructuredReply = { status: "completed"; output: unknown; provenance: ProviderProvenance } | { status: "refusal" | "incomplete"; provenance?: ProviderProvenance };
export type CallStructured = (request: StructuredRequest) => Promise<StructuredReply>;
export const replySchema = runtimeSchema<StructuredReply>({ anyOf: [
  object({ status: { type: "string", enum: ["completed"] }, output: true, provenance: provenanceSchema.json }),
  object({ status: { type: "string", enum: ["refusal", "incomplete"] }, provenance: provenanceSchema.json }, ["status"]),
] });
