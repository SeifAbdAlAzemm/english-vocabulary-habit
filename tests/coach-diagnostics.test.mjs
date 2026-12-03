import test from "node:test";
import assert from "node:assert/strict";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { ContractError, ProviderFailure } from "../src/features/coach/engine/contracts.ts";
import { diagnostic, httpDiagnostic, logCoachDiagnostic, sanitizeDiagnostic, validationDiagnostic } from "../src/features/coach/engine/diagnostics.ts";
import { createOpenRouterProvider } from "../src/features/coach/openrouter-provider.ts";
import { FREE_PILOT as P } from "../src/features/coach/pilot-config.ts";

const secret = "SYNTHETIC_PRIVATE_RESPONSE_AND_CREDENTIAL";
const input = { purpose: "day0", target_word: "analysis", first_sentence: "My analysis explains our weekly results." };
const grade = { score: 2, reason: "The target word fits the intended meaning.", hints: [], issues: [] };
const provenance = { mode: "mock", provider: "fixture", model: "fixture" };
const reply = output => ({ status: "completed", output, provenance });
const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error("Unexpected network: diagnostics tests must stay offline"); };
test.after(() => { globalThis.fetch = originalFetch; });

test("JSON, schema, semantic and safety failures retain distinct bounded rules and field paths", async t => {
  for (const [name, operation, value, output, category, rule, path] of [
    ["JSON", "evaluate", input, '{"private":"'+secret+'",', "json_parse", "invalid_json", "$.output"],
    ["schema type", "evaluate", input, { ...grade, score: secret }, "schema_validation", "enum", "$.score"],
    ["missing field", "evaluate", input, { score: 2, hints: [], issues: [] }, "schema_validation", "required", "$.reason"],
    ["safety hint", "evaluate", input, { ...grade, hints: ['Rewrite it as "'+secret+'"'] }, "safety_validation", "obviousCorrectionLeak", "$.hints[0]"],
    ["semantic rewrite", "correct", { ...input, accepted_evaluation: grade, learner_choice: { kind: "no_correction_needed" } }, { corrected_version: secret, explanation: "Synthetic explanation" }, "semantic_validation", "unnecessaryScore2Rewrite", "$.corrected_version"],
    ["safety fence", "correct", { ...input, accepted_evaluation: grade, learner_choice: { kind: "cant_correct" } }, { corrected_version: input.first_sentence, explanation: "```"+secret }, "safety_validation", "codeFence", "$.explanation"],
  ]) await t.test(name, async () => {
    let calls = 0;
    const result = await createCoachEngine(async () => { calls++; return reply(output); })[operation](value);
    assert.equal(result.ok, false); assert.equal(result.error.code, "invalid_output"); assert.equal(result.data, undefined); assert.equal(calls, 1);
    assert.deepEqual(result.error.diagnostic, { category, phase: "output", issues: [{ rule, path }] });
    assert.ok(!JSON.stringify(result).includes(secret));
  });
});

test("input and reply diagnostics preserve existing rejection gates and never expose input", async () => {
  let calls = 0;
  const engine = createCoachEngine(async () => { calls++; return reply(grade); });
  const bad = await engine.correct({ ...input, accepted_evaluation: { ...grade, score: 1 }, learner_choice: { kind: "no_correction_needed" } });
  assert.equal(bad.error.code, "invalid_input"); assert.equal(calls, 0);
  assert.deepEqual(bad.error.diagnostic, { category: "semantic_validation", phase: "input", issues: [{ rule: "score2Acknowledgment", path: "$.learner_choice.kind" }] });
  const envelope = await createCoachEngine(async () => ({ status: secret })).evaluate(input);
  assert.equal(envelope.error.diagnostic.category, "schema_validation"); assert.equal(envelope.error.diagnostic.phase, "reply");
  assert.ok(!JSON.stringify(envelope).includes(secret));
});

test("untrusted diagnostic keys, paths, messages and values never reach the server log", () => {
  const lines = [], warn = console.warn;
  console.warn = line => lines.push(line);
  try {
    logCoachDiagnostic("evaluate", "day7", { category: "schema_validation", phase: "output", issues: Array(30).fill({ rule: secret, path: "$."+secret }),
      response: secret, credential: secret, message: secret, http_status: secret, rate_limit: { retry_after_seconds: secret, remaining_requests: 2, extra: secret } });
    assert.equal(lines.length, 1); assert.ok(!lines[0].includes(secret));
    const item = JSON.parse(lines[0].slice("COACH_DIAGNOSTIC ".length));
    assert.equal(item.issues.length, 8); assert.ok(item.issues.every(i => i.rule === "unclassified" && i.path === "$"));
    assert.deepEqual(item.rate_limit, { remaining_requests: 2 }); assert.equal(item.http_status, undefined); assert.equal(item.response, undefined);
    logCoachDiagnostic("evaluate", "day0", { category: secret, phase: secret }); assert.equal(lines.length, 1);
    assert.equal(sanitizeDiagnostic({ get category() { throw Error(secret); } }), undefined);
    console.warn = () => { throw Error(secret); };
    assert.doesNotThrow(() => logCoachDiagnostic("evaluate", "day0", diagnostic("json_parse", "output", "invalid_json")));
  } finally { console.warn = warn; }
});

test("provider-carried diagnostics are sanitized again and unrestricted exceptions stay private", async () => {
  for (const thrown of [new SyntaxError(secret), new ContractError([{ rule: secret, path: secret }]),
    new ProviderFailure("invalid_output", provenance, { category: "schema_validation", phase: "provider", issues: [{ rule: secret, path: secret }], payload: secret }), new Error(secret)]) {
    const result = await createCoachEngine(async () => { throw thrown; }).evaluate(input);
    assert.equal(result.ok, false); assert.ok(!JSON.stringify(result).includes(secret));
  }
});

function router(response, status = 200, headers = {}) {
  let calls = 0;
  const transport = async url => {
    if (String(url).endsWith("/endpoints")) return Response.json({ data: { id: P.model, endpoints: [{ provider_name: P.upstream, tag: P.providerSlug, status: 0, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["structured_outputs", "response_format", "max_tokens", "reasoning"] }] } });
    assert.equal(String(url), "https://openrouter.ai/api/v1/chat/completions"); calls++;
    return new Response(JSON.stringify(response), { status, headers: { "content-type": "application/json", ...headers } });
  };
  return { calls: () => calls, engine: createCoachEngine(createOpenRouterProvider("offline-placeholder", transport), { timeout_ms: P.timeout_ms, max_output_tokens: P.max_output_tokens }) };
}
const completion = () => ({ id: "synthetic-request", provider: P.upstream, model: P.model, choices: [{ finish_reason: "stop", message: { content: JSON.stringify(grade) } }], usage: { prompt_tokens: 20, completion_tokens: 10, cost: 0 } });

test("adapter distinguishes malformed JSON, envelope shape, identity and price safeguards", async t => {
  for (const [name, change, category, rule, path] of [
    ["JSON", r => r.choices[0].message.content = secret, "json_parse", "invalid_json", "$.choices[0].message.content"],
    ["choices", r => r.choices = [], "schema_validation", "choice_count", "$.choices"],
    ["provider", r => r.provider = secret, "semantic_validation", "provider_mismatch", "$.provider"],
    ["price", r => r.usage.cost = .01, "safety_validation", "nonzero_cost", "$.usage.cost"],
  ]) await t.test(name, async () => {
    const response = completion(); change(response); const h = router(response), result = await h.engine.evaluate(input);
    assert.equal(result.error.code, "invalid_output"); assert.equal(h.calls(), 1);
    assert.deepEqual(result.error.diagnostic, { category, phase: "provider", issues: [{ rule, path }] });
    assert.ok(!JSON.stringify(result).includes(secret));
  });
});

test("429 retains only bounded numeric rate-limit metadata, never retries or logs raw headers/body", async () => {
  const h = router({ error: { message: secret, metadata: { private: secret } } }, 429, {
    "retry-after": "60", "x-ratelimit-limit-requests": "20", "x-ratelimit-remaining-requests": "0", "x-ratelimit-reset-requests": "1.5m", "authorization": secret, "x-private": secret,
  });
  const result = await h.engine.evaluate(input); assert.equal(result.error.code, "rate_limited"); assert.equal(h.calls(), 1);
  assert.deepEqual(result.error.diagnostic, { category: "provider", phase: "provider", issues: [{ rule: "rate_limited", path: "$" }], http_status: 429,
    rate_limit: { retry_after_seconds: 60, request_limit: 20, remaining_requests: 0, reset_after_seconds: 90 } });
  assert.ok(!JSON.stringify(result).includes(secret));
  const bad = httpDiagnostic(429, new Headers({ "retry-after": secret, "x-ratelimit-limit-requests": "999999999999999999", "x-ratelimit-remaining-requests": "-1", "x-ratelimit-reset-requests": secret }));
  assert.equal(bad.rate_limit, undefined); assert.ok(!JSON.stringify(bad).includes(secret));
  assert.equal(httpDiagnostic(429, new Headers({ "retry-after": "Wed, 02 Dec 2026 12:01:00 GMT" }), Date.parse("2026-12-02T12:00:00Z")).rate_limit.retry_after_seconds, 60);
});

test("successful accepted output and provenance remain unchanged and contain no diagnostics", async () => {
  const result = await createCoachEngine(async () => reply(grade)).evaluate(input);
  assert.equal(result.ok, true); assert.deepEqual(result.data, grade); assert.equal(result.error, undefined); assert.equal(result.meta.provider_attempts, 1);
});

test("malformed diagnostic objects and unavailable headers cannot replace the original failure", async () => {
  const malformed = new ContractError([null, { get rule() { throw Error(secret); } }]);
  assert.equal(validationDiagnostic(malformed, "output").issues[0].rule, "unclassified");
  const headers = { get() { throw Error(secret); } };
  assert.deepEqual(httpDiagnostic(429, headers), { category: "provider", phase: "provider", issues: [{ rule: "rate_limited", path: "$" }], http_status: 429 });
  const result = await createCoachEngine(async () => { throw new ProviderFailure("rate_limited", provenance, httpDiagnostic(429, headers)); }).evaluate(input);
  assert.equal(result.error.code, "rate_limited"); assert.ok(!JSON.stringify(result).includes(secret));
});
