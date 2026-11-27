import test from "node:test";
import assert from "node:assert/strict";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { createFakeProvider } from "../src/features/coach/engine/fake.ts";
import { DAY0_MOCK_FIXTURES, DAY7_MOCK_FIXTURES } from "../src/features/coach/mock-fixtures.ts";

test("finite mock catalog supports saved lowercase, title-case and uppercase targets without changing learner evidence", async () => {
  for (const target_word of ["analysis", "Analysis", "ANALYSIS"]) {
    const engine = createCoachEngine(createFakeProvider(DAY0_MOCK_FIXTURES));
    const input = { purpose: "day0", target_word, first_sentence: "My analysis explains the weekly results." };
    const before = structuredClone(input);
    const evaluation = await engine.evaluate(input);
    assert.equal(evaluation.ok, true, `${target_word}: ${evaluation.error?.code}`);
    assert.equal(evaluation.data.score, 2); assert.deepEqual(evaluation.data.hints, []);
    const correction = await engine.correct({ ...input, accepted_evaluation: evaluation.data, learner_choice: { kind: "no_correction_needed" } });
    assert.equal(correction.ok, true, `${target_word}: ${correction.error?.code}`);
    assert.equal(correction.data.corrected_version, input.first_sentence);
    assert.deepEqual(input, before);
    const day7 = await createCoachEngine(createFakeProvider(DAY7_MOCK_FIXTURES)).evaluate({ ...input, purpose: "day7", first_sentence: "My analysis identifies three useful patterns." });
    assert.equal(day7.ok, true, `${target_word} Day +7: ${day7.error?.code}`);
    assert.equal(day7.data.score, 2);
  }
});

test("target aliases never loosen exact sentence, purpose, context or learner-choice matching", async () => {
  const engine = createCoachEngine(createFakeProvider(DAY0_MOCK_FIXTURES));
  const input = { purpose: "day0", target_word: "Analysis", first_sentence: "My analysis explains the weekly results." };
  for (const change of [{ target_word: "Other" }, { target_word: "aNaLySiS" }, { target_word: " Analysis" },
    { first_sentence: "My Analysis explains the weekly results." }, { first_sentence: input.first_sentence + " " },
    { first_sentence: "My analysis explains the monthly results." }, { purpose: "day7" }, { context: { meaning: "Uncatalogued context" } }]) {
    const result = await engine.evaluate({ ...input, ...change });
    assert.equal(result.ok, false); assert.equal(result.error.code, "configuration_missing");
  }
  const evaluation = { score: 2, reason: "The noun naturally names an examination of results.", hints: [], issues: [] };
  const result = await engine.correct({ ...input, accepted_evaluation: evaluation, learner_choice: { kind: "second_attempt", second_sentence: "My analysis explains new observations." } });
  assert.equal(result.ok, false); assert.equal(result.error.code, "configuration_missing");
});
