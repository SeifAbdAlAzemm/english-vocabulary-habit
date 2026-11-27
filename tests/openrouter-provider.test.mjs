import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { createOpenRouterProvider } from "../src/features/coach/openrouter-provider.ts";
import { FREE_PILOT as P, localFreePilotAllowed } from "../src/features/coach/pilot-config.ts";

// Authored synthetic software fixture; no learner-record export is used here.
const input = { purpose: "day0", target_word: "adapt", first_sentence: "I adapt with new game rules by practicing each evening." };
const evaluation = { score: 1, reason: "The intended adjustment is clear, but the verb's preposition needs attention.", hints: ["Consider the usual preposition following this verb when describing adjustment."], issues: ["collocation"] };
const catalog = () => ({ data: { id: P.model, endpoints: [{ provider_name: "Baidu", tag: "baidu", status: 0, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["response_format", "structured_outputs", "max_tokens", "reasoning"] }] } });
const reply = output => ({ id: "gen-offline-router", provider: "Baidu", model: P.model.replace(/:free$/, ""), choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(output) } }], usage: { prompt_tokens: 500, completion_tokens: 100, cost: 0 } });
const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error("Ordinary tests cannot use the live network"); };
test.after(() => { globalThis.fetch = originalFetch; });
function harness({ route = catalog(), response = reply(evaluation), status = 200 } = {}) {
  const generations = [], metadata = [];
  const transport = async (url, init) => {
    if (String(url).endsWith("/endpoints")) { metadata.push(init); return new Response(JSON.stringify(route), { headers: { "content-type": "application/json" } }); }
    generations.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify(response), { status, headers: { "content-type": "application/json" } });
  };
  return { generations, metadata, engine: createCoachEngine(createOpenRouterProvider("offline-router-key", transport), { timeout_ms: P.timeout_ms, max_output_tokens: P.max_output_tokens }) };
}
// Only engine settings enter the pure engine, never the provider/price policy.
function engine(h) { return h.engine; }
test("OpenRouter uses the exact free model/provider, strict schema and zero-price routing without personal context", async () => {
  const h = harness(); const result = await engine(h).evaluate(input);
  assert.equal(result.ok, true); assert.deepEqual(result.data, evaluation); assert.equal(h.generations.length, 1);
  const { url, body } = h.generations[0]; assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(body.model, P.model); assert.equal(body.models, undefined); assert.equal(body.tools, undefined);
  assert.deepEqual(body.provider, { only: ["baidu"], allow_fallbacks: false, require_parameters: true, data_collection: "allow", max_price: { prompt: 0, completion: 0, request: 0 } });
  assert.equal(body.response_format.type, "json_schema"); assert.equal(body.response_format.json_schema.strict, true);
  assert.equal(body.max_tokens, 4096); assert.equal(body.reasoning, undefined, "The approved free endpoint requires its default reasoning; do not send enabled:false");
  assert.deepEqual(JSON.parse(body.messages[1].content), input); assert.equal(h.metadata[0].headers, undefined);
  assert.equal(h.metadata[0].cache, "no-store", "Price checks must not reuse a Next.js fetch cache");
  assert.equal(result.meta.provider, "openrouter/baidu"); assert.equal(result.meta.model, P.model); assert.equal(result.meta.mode, "live");
});
test("changed pricing, missing strict schema support, wrong provider or missing route fail before generation", async () => {
  for (const change of [r => r.data.id = "openrouter/free", r => r.data.endpoints[0].pricing.prompt = "0.0001",
    r => r.data.endpoints[0].pricing.completion = "0.0001", r => r.data.endpoints[0].pricing.request = "0.01",
    r => r.data.endpoints[0].supported_parameters = ["response_format"], r => r.data.endpoints[0].provider_name = "Other",
    r => r.data.endpoints = []]) {
    const route = catalog(); change(route); const h = harness({ route }); const result = await engine(h).evaluate(input);
    assert.equal(result.error.code, "configuration_missing"); assert.equal(h.generations.length, 0);
  }
});
test("refusal, incomplete JSON, unexpected output/provider/model and nonzero reported cost never become grades", async () => {
  for (const [change, expected] of [
    [r => r.choices[0].message.refusal = "Declined", "refusal"], [r => r.choices[0].finish_reason = "length", "incomplete"],
    [r => r.choices[0].message.content = "invalid-json", "invalid_output"], [r => r.provider = "Other", "invalid_output"],
    [r => r.model = "paid-model", "invalid_output"], [r => r.usage.cost = 0.01, "invalid_output"],
    [r => r.choices[0].message.content = JSON.stringify({ ...evaluation, corrected_version: "Leaked answer" }), "invalid_output"],
  ]) { const response = reply(evaluation); change(response); const h = harness({ response }); const result = await engine(h).evaluate(input); assert.equal(result.error.code, expected); assert.equal(h.generations.length, 1); }
});
test("SDK 429/500/401 failures have zero implicit retries and no fabricated assessment", async () => {
  for (const [status, code] of [[429, "rate_limited"], [500, "provider_unavailable"], [401, "configuration_missing"]]) {
    const h = harness({ status, response: { error: { message: "Offline failure" } } }); const result = await engine(h).evaluate(input);
    assert.equal(result.error.code, code); assert.equal(result.data, undefined); assert.equal(h.generations.length, 1);
  }
});
test("correction consumes accepted context and the independent second attempt, leaving first grading unchanged", async () => {
  const correction = { corrected_version: "I adapt to new game rules by practicing each evening.", explanation: "The second attempt fixes the verb's preposition.", pattern: null, alternative: null };
  const h = harness({ response: reply(correction) }); const choice = { kind: "second_attempt", second_sentence: correction.corrected_version };
  const result = await engine(h).correct({ ...input, accepted_evaluation: evaluation, learner_choice: choice });
  assert.equal(result.ok, true); assert.equal(result.data.corrected_version, choice.second_sentence); assert.equal(result.data.pattern, undefined);
  const sent = JSON.parse(h.generations[0].body.messages[1].content); assert.deepEqual(sent.accepted_evaluation, evaluation); assert.deepEqual(sent.learner_choice, choice);
});
test("free configuration requires explicit provider, exact local owner and private marker, regardless of key presence", () => {
  const owner = randomUUID(), id = `orfree_${randomUUID().replaceAll("-", "")}`;
  const env = { nodeEnv: "development", enabled: "1", url: "http://127.0.0.1:54321", owner, pilotId: id, provider: P.provider, keyPresent: true, credentialPresent: true };
  assert.equal(localFreePilotAllowed(env, owner, id), true);
  for (const patch of [{ provider: "openai" }, { enabled: "0" }, { nodeEnv: "production" }, { offline: "1" }, { runtimeTest: "1" }, { url: "https://example.supabase.co" }, { keyPresent: false }])
    assert.equal(localFreePilotAllowed({ ...env, ...patch }, owner, id), false);
  assert.equal(localFreePilotAllowed(env, randomUUID(), id), false);
});
test("mandatory provider reasoning is excluded from learner-facing Stage 1 results", async () => {
  const response = reply(evaluation); response.choices[0].message.reasoning = "Untrusted internal text containing an answer.";
  response.choices[0].message.reasoning_details = [{ text: "An internal rewritten sentence." }];
  const result = await engine(harness({response})).evaluate(input);
  assert.equal(result.ok,true); assert.deepEqual(result.data,evaluation);
  assert.ok(!JSON.stringify(result).includes("internal rewritten"));
});
