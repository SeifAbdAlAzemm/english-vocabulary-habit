import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createOpenAIProvider, openAIWireSchema } from "../src/features/coach/openai-provider.ts";
import { PILOT, localPilotAllowed } from "../src/features/coach/pilot-config.ts";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { evaluationSchema, correctionSchema } from "../src/features/coach/engine/contracts.ts";

const input = { purpose: "day0", target_word: "assess", first_sentence: "We assessed the risks before opening the new workshop." };
const assessment = { score: 2, reason: "The verb naturally describes evaluating risks.", hints: [], issues: [] };
const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error("Default tests must never reach a live provider"); };
test.after(() => { globalThis.fetch = originalFetch; });
function response(output, options = {}) {
  return { id: "resp_offline_transport", object: "response", model: PILOT.model, status: "completed",
    output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(output) }] }],
    usage: { input_tokens: 500, output_tokens: 100 }, ...options };
}
function harness(body = response(assessment), status = 200) {
  const requests = [];
  const provider = createOpenAIProvider("offline-transport-test-key", async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(init.body), signal: init.signal });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "x-request-id": "req_offline_transport" } });
  });
  return { requests, coach: createCoachEngine(provider, { timeout_ms: PILOT.timeout_ms, max_output_tokens: PILOT.max_output_tokens }) };
}
test("official SDK makes one Responses request with the exact approved private-pilot configuration", async () => {
  const h = harness(), result = await h.coach.evaluate(input);
  assert.equal(result.ok, true); assert.deepEqual(result.data, assessment); assert.equal(h.requests.length, 1);
  const request = h.requests[0]; assert.equal(request.url, "https://api.openai.com/v1/responses");
  assert.equal(request.body.model, PILOT.model); assert.equal(request.body.max_output_tokens, 1200);
  assert.equal(request.body.store, false); assert.equal(request.body.service_tier, "default");
  assert.deepEqual(request.body.reasoning, { effort: "none" }); assert.equal(request.body.tools, undefined);
  assert.equal(request.body.text.format.strict, true); assert.equal(request.body.text.format.type, "json_schema");
  assert.ok(Buffer.byteLength(JSON.stringify(request.body)) <= 16384);
  assert.deepEqual(JSON.parse(request.body.input), input); assert.equal(result.meta.mode, "live");
  assert.equal(result.meta.model, PILOT.model); assert.equal(result.meta.request_id, "req_offline_transport");
  assert.deepEqual(result.meta.usage, { input_tokens: 500, output_tokens: 100 });
});
test("strict wire schema closes objects and makes optional correction fields required and nullable", () => {
  const evaluation = openAIWireSchema(evaluationSchema.json), correction = openAIWireSchema(correctionSchema.json);
  assert.equal(evaluation.additionalProperties, false); assert.deepEqual(evaluation.required, Object.keys(evaluation.properties));
  assert.equal(evaluation.properties.issues.uniqueItems, undefined); assert.equal(evaluation.properties.hints.maxItems, 2);
  assert.deepEqual(correction.required, Object.keys(correction.properties));
  assert.deepEqual(correction.properties.pattern.anyOf[1], { type: "null" });
  assert.deepEqual(correction.properties.alternative.anyOf[1], { type: "null" });
});
test("real provenance, accepted context and score-2 acknowledgment retain the unchanged correction contract", async () => {
  const h = harness(response({ corrected_version: input.first_sentence, explanation: "The target verb is appropriately used.", pattern: null, alternative: null }));
  const result = await h.coach.correct({ ...input, accepted_evaluation: assessment, learner_choice: { kind: "no_correction_needed" } });
  assert.equal(result.ok, true); assert.deepEqual(result.data, { corrected_version: input.first_sentence, explanation: "The target verb is appropriately used." });
  assert.equal(result.meta.mode, "live"); assert.equal(result.meta.operation, "correct");
  const sent = JSON.parse(h.requests[0].body.input); assert.deepEqual(sent.accepted_evaluation, assessment);
  assert.deepEqual(sent.learner_choice, { kind: "no_correction_needed" });
});
test("refusal, incomplete, malformed JSON, correction leaks and unexpected models cannot become assessments", async () => {
  for (const [body, code] of [
    [response(null, { output: [{ type: "message", content: [{ type: "refusal", refusal: "Declined" }] }] }), "refusal"],
    [response(null, { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }), "incomplete"],
    [response(null, { output: [{ type: "message", content: [{ type: "output_text", text: "invalid-json" }] }] }), "invalid_output"],
    [response({ ...assessment, corrected_version: "A leaked repair." }), "invalid_output"],
    [response({ ...assessment, hints: ["one", "two", "three"] }), "invalid_output"],
    [response(assessment, { model: "unapproved-model" }), "invalid_output"],
  ]) {
    const h = harness(body), result = await h.coach.evaluate(input);
    assert.equal(result.ok, false); assert.equal(result.error.code, code); assert.equal(result.data, undefined); assert.equal(h.requests.length, 1);
  }
});
test("429, 500, bad configuration and request timeout never retry implicitly", async () => {
  for (const [status, code] of [[429, "rate_limited"], [500, "provider_unavailable"], [401, "configuration_missing"], [400, "configuration_missing"]]) {
    const h = harness({ error: { message: "Offline failure", type: "test" } }, status), result = await h.coach.evaluate(input);
    assert.equal(result.error.code, code); assert.equal(h.requests.length, 1);
  }
  let calls = 0;
  const provider = createOpenAIProvider("offline-key", async (_url, init) => {
    calls++; return new Promise((_ok, fail) => init.signal.addEventListener("abort", () => fail(new DOMException("Aborted", "AbortError")), { once: true }));
  });
  const result = await createCoachEngine(provider, { timeout_ms: 20, max_output_tokens: 1200 }).evaluate(input);
  assert.equal(result.error.code, "timeout"); assert.equal(calls, 1);
});
test("oversized serialized input fails closed before transport; saved input is never truncated", async () => {
  const h = harness(); const huge = { ...input, first_sentence: "字".repeat(5000), context: { meaning: "字".repeat(5000) } };
  const result = await h.coach.evaluate(huge); assert.equal(result.error.code, "configuration_missing"); assert.equal(h.requests.length, 0);
  assert.equal(huge.first_sentence.length, 5000);
});
test("a key cannot enable live transport outside the exact local owner, marker and fixed UTC day", () => {
  const owner = randomUUID(), id = `pilot_${randomUUID().replaceAll("-", "")}`, day = "2026-11-22";
  const env = { nodeEnv: "development", enabled: "1", url: "http://127.0.0.1:54321", owner, pilotId: id, activationDate: day, keyPresent: true, credentialPresent: true };
  assert.equal(localPilotAllowed(env, owner, id, day), true);
  for (const patch of [{ nodeEnv: "production" }, { enabled: "0" }, { url: "https://example.supabase.co" }, { owner: randomUUID() },
    { activationDate: "2026-11-21" }, { keyPresent: false }, { credentialPresent: false }, { offline: "1" }, { runtimeTest: "1" }])
    assert.equal(localPilotAllowed({ ...env, ...patch }, owner, id, day), false);
  assert.equal(localPilotAllowed(env, owner, "wrong-marker", day), false);
  assert.equal(localPilotAllowed(env, owner, id, "2026-11-23"), false);
});
