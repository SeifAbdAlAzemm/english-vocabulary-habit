import type { Evaluation, EvaluationInput, LearnerChoice } from "./engine/contracts.ts";
import type { FakeFixture } from "./engine/fake.ts";

// Finite synthetic fixtures, not a dictionary, grading algorithm or approved golden labels.
// The exact first AND second inputs must match; unknown learner work has no invented result.
// Explicit finite target aliases cover normal manual capitalization. The provider
// still compares the complete input exactly; sentences/context/choices are untouched.
function withTargetCaseAliases(fixtures: readonly FakeFixture[]): readonly FakeFixture[] {
  return Object.freeze(fixtures.flatMap(fixture => {
    const input = fixture.input as EvaluationInput;
    const target = input.target_word;
    return [...new Set([target, target[0].toUpperCase() + target.slice(1), target.toUpperCase()])]
      .map(target_word => ({ ...fixture, input: { ...input, target_word } }));
  }));
}
const fixtures: FakeFixture[] = [];
function add(target: string, sentence: string, evaluation: Evaluation, corrected: string, explanation: string, second?: string) {
  const input: EvaluationInput = { purpose: "day0", target_word: target, first_sentence: sentence };
  fixtures.push({ operation: "evaluate", input, output: evaluation });
  const choices: LearnerChoice[] = [{ kind: "cant_correct" }];
  if (evaluation.score === 2) choices.push({ kind: "no_correction_needed" });
  if (second) choices.push({ kind: "second_attempt", second_sentence: second });
  for (const choice of choices) fixtures.push({ operation: "correct", input: { ...input, accepted_evaluation: evaluation, learner_choice: choice },
    output: { corrected_version: corrected, explanation } });
}
add("analysis", "My analysis explains the weekly results.", { score: 2, reason: "The noun naturally names an examination of results.", hints: [], issues: [] },
  "My analysis explains the weekly results.", "The target noun fits naturally. No target-word correction is needed.");
add("derive", "We derive our estimate of last month's measurements.", { score: 1, reason: "The source relationship is understandable, but its preposition needs repair.", hints: ["Check the preposition introducing a source."], issues: ["collocation"] },
  "We derive our estimate from last month's measurements.", "The source follows from. The initial assessment stays unchanged.", "We derive our estimate from last month's measurements.");
add("policy", "The team discussed its plans yesterday.", { score: 0, reason: "The target word is missing.", hints: ["Use the target word in your own intended context."], issues: ["missing_target"] },
  "The team discussed its policy yesterday.", "Your revision supplies the target noun. The first score remains evidence of the original attempt.", "The team discussed its policy yesterday.");
for (const failure of ["timeout", "rate_limited", "refusal", "provider_unavailable"] as const)
  fixtures.push({ operation: "evaluate", input: { purpose: "day0", target_word: "analysis", first_sentence: `This synthetic analysis tests ${failure}.` }, failure });
fixtures.push({ operation: "evaluate", input: { purpose: "day0", target_word: "analysis", first_sentence: "This synthetic analysis tests invalid output." }, output: { score: 7, correction: "Forbidden" } });
export const DAY0_MOCK_FIXTURES: readonly FakeFixture[] = withTargetCaseAliases(fixtures);

// Separate purpose and finite inputs. A known Day 0 fixture is never silently
// relabeled as a Day +7 assessment, and Stage 2 fixtures do not exist here.
export const DAY7_MOCK_FIXTURES: readonly FakeFixture[] = withTargetCaseAliases([
  { operation: "evaluate", input: { purpose: "day7", target_word: "derive", first_sentence: "We derive our estimate of last month's measurements." },
    output: { score: 1, reason: "The source relationship is clear, but its preposition needs repair.", hints: ["Check which preposition introduces a source."], issues: ["collocation"] } },
  { operation: "evaluate", input: { purpose: "day7", target_word: "analysis", first_sentence: "My analysis identifies three useful patterns." },
    output: { score: 2, reason: "The target noun naturally names an examination of patterns.", hints: [], issues: [] } },
  { operation: "evaluate", input: { purpose: "day7", target_word: "analysis", first_sentence: "My analysis of the monthly results helps our team plan." },
    output: { score: 2, reason: "The target noun fits the stated examination naturally.", hints: [], issues: [] } },
  { operation: "evaluate", input: { purpose: "day7", target_word: "analysis", first_sentence: "My analysis explains the weekly results." },
    output: { score: 2, reason: "The noun is appropriate. This linguistic fixture does not establish independent authorship.", hints: [], issues: [] } },
  { operation: "evaluate", input: { purpose: "day7", target_word: "analysis", first_sentence: "Our team discussed the report yesterday." },
    output: { score: 0, reason: "The target word is absent.", hints: ["Use the target word in a new context of your own."], issues: ["missing_target"] } },
  ...(["timeout", "provider_unavailable", "rate_limited", "refusal"] as const).map(failure => ({ operation: "evaluate" as const,
    input: { purpose: "day7", target_word: "analysis", first_sentence: `This independent analysis tests ${failure}.` }, failure })),
]);
