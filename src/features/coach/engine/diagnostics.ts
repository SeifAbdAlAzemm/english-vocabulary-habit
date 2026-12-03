import { ContractError, ProviderFailure } from "./contracts.ts";
import type { FailureDiagnostic, Operation } from "./contracts.ts";

const categories = ["json_parse", "schema_validation", "semantic_validation", "safety_validation", "provider"];
const phases = ["input", "reply", "output", "provider", "provenance", "acceptance"];
const semantic = ["score2Acknowledgment", "independentSecondAttempt", "unnecessaryScore2Rewrite"];
const safety = ["obviousCorrectionLeak", "codeFence", "nonzero_cost"];
const rules = new Set(["depth", "forbidden", "anyOf", "enum", "string", "stringLength", "integer", "array", "arrayLength", "uniqueItems", "object", "additionalProperties", "required",
  ...semantic, ...safety, "invalid_json", "response_size", "model_mismatch", "provider_mismatch", "choice_count", "finish_reason", "message_content", "tool_calls", "provenance_mismatch", "http_error", "rate_limited", "unclassified"]);
const fields = new Set(["score", "reason", "hints", "issues", "corrected_version", "explanation", "pattern", "alternative", "target_word", "first_sentence", "context", "meaning", "part_of_speech", "source_example", "purpose", "accepted_evaluation", "learner_choice", "kind", "second_sentence", "status", "output", "provenance", "mode", "provider", "model", "request_id", "usage", "input_tokens", "output_tokens", "choices", "message", "content", "tool_calls", "finish_reason", "cost"]);
function safePath(value: unknown): string {
  if (typeof value !== "string" || value.length > 160 || !/^\$(?:\.[a-z_]+|\[\d{1,3}\]){0,8}$/.test(value)) return "$";
  return [...value.matchAll(/\.([a-z_]+)/g)].every(m => fields.has(m[1])) ? value : "$";
}
const bounded = (v: unknown, max: number): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max;

// Rebuild a bounded projection. Never stringify errors, payloads, arbitrary keys,
// header collections, messages, request IDs or caller-supplied diagnostic strings.
export function sanitizeDiagnostic(value: unknown): FailureDiagnostic | undefined {
  try {
    if (!value || typeof value !== "object") return;
    const v = value as Record<string, unknown>;
    if (typeof v.category !== "string" || !categories.includes(v.category) || typeof v.phase !== "string" || !phases.includes(v.phase)) return;
    const issues = (Array.isArray(v.issues) ? v.issues.slice(0, 8) : []).map(x => ({
      rule: x && typeof x.rule === "string" && rules.has(x.rule) ? x.rule : "unclassified", path: safePath(x?.path),
    }));
    const out: FailureDiagnostic = { category: v.category as FailureDiagnostic["category"], phase: v.phase as FailureDiagnostic["phase"], issues: issues.length ? issues : [{ rule: "unclassified", path: "$" }] };
    if (bounded(v.http_status, 599) && v.http_status >= 100) out.http_status = v.http_status;
    if (v.rate_limit && typeof v.rate_limit === "object") {
      const rate = v.rate_limit as Record<string, unknown>;
      const selected: NonNullable<FailureDiagnostic["rate_limit"]> = {};
      for (const key of ["retry_after_seconds", "request_limit", "remaining_requests", "reset_after_seconds"] as const)
        if (bounded(rate[key], key.endsWith("seconds") ? 86400 : 1_000_000)) selected[key] = rate[key];
      if (Object.keys(selected).length) out.rate_limit = selected;
    }
    return out;
  } catch { return; }
}
export function diagnostic(category: FailureDiagnostic["category"], phase: FailureDiagnostic["phase"], rule: string, path = "$"): FailureDiagnostic {
  return sanitizeDiagnostic({ category, phase, issues: [{ rule, path }] })!;
}
export function validationDiagnostic(caught: unknown, phase: FailureDiagnostic["phase"]): FailureDiagnostic {
  try {
  if (caught instanceof ProviderFailure) {
    const safe = sanitizeDiagnostic(caught.diagnostic);
    if (safe) return safe;
  }
  if (caught instanceof SyntaxError) return diagnostic("json_parse", phase, "invalid_json", phase === "output" ? "$.output" : "$.choices[0].message.content");
  if (caught instanceof ContractError && Array.isArray(caught.issues)) {
    const category = caught.issues.some(i => i && safety.includes(i.rule)) ? "safety_validation" : caught.issues.some(i => i && semantic.includes(i.rule)) ? "semantic_validation" : "schema_validation";
    return sanitizeDiagnostic({ category, phase, issues: caught.issues })!;
  }
  } catch { /* An unexpected diagnostic object cannot replace the original failure. */ }
  return diagnostic(phase === "provider" ? "provider" : "schema_validation", phase, "unclassified");
}
export function httpDiagnostic(status: number | undefined, headers?: Headers, now = Date.now()): FailureDiagnostic {
  const out = diagnostic("provider", "provider", status === 429 ? "rate_limited" : "http_error");
  out.http_status = status;
  try { if (status === 429 && headers) {
    const integer = (name: string) => { const v = headers.get(name)?.trim(); return v && /^\d{1,7}$/.test(v) ? Number(v) : undefined; };
    const retry = headers.get("retry-after")?.trim();
    const retrySeconds = retry && /^\d{1,5}$/.test(retry) ? Number(retry) : retry && /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(retry) ? Math.max(0, Math.ceil((Date.parse(retry) - now) / 1000)) : undefined;
    const reset = headers.get("x-ratelimit-reset-requests")?.trim().match(/^(\d{1,5}(?:\.\d{1,3})?)(ms|s|m|h)$/);
    out.rate_limit = { retry_after_seconds: retrySeconds, request_limit: integer("x-ratelimit-limit-requests"), remaining_requests: integer("x-ratelimit-remaining-requests"),
      reset_after_seconds: reset ? Math.ceil(Number(reset[1]) * ({ ms: .001, s: 1, m: 60, h: 3600 }[reset[2]] ?? 0)) : undefined };
  } } catch { /* Retain only the status when optional headers cannot be inspected. */ }
  return sanitizeDiagnostic(out)!;
}
export function logCoachDiagnostic(operation: Operation, purpose: "day0" | "day7", value: unknown): void {
  try {
    const safe = sanitizeDiagnostic(value);
    if (safe && ["evaluate", "correct"].includes(operation) && ["day0", "day7"].includes(purpose))
      console.warn("COACH_DIAGNOSTIC " + JSON.stringify({ operation, purpose, ...safe }));
  } catch { /* Diagnostics cannot change acceptance, persistence or retry behavior. */ }
}
