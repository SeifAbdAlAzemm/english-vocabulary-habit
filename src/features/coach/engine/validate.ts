import { normalizeProductionV1 } from "../../../lib/production-comparison.ts";
import { ContractError, correctionInputSchema, correctionSchema, evaluationInputSchema, evaluationSchema } from "./contracts.ts";
import type { Correction, CorrectionInput, Evaluation, EvaluationInput } from "./contracts.ts";

function invalid(rule: string, path = "$"): never { throw new ContractError([{ path, rule }]); }
export function parseEvaluationInput(value: unknown): EvaluationInput { return evaluationInputSchema.parse(value); }
export function parseCorrectionInput(value: unknown): CorrectionInput {
  const input = correctionInputSchema.parse(value);
  if (input.learner_choice.kind === "no_correction_needed" && input.accepted_evaluation.score !== 2) invalid("score2Acknowledgment", "$.learner_choice.kind");
  if (input.learner_choice.kind === "second_attempt" && (!normalizeProductionV1(input.learner_choice.second_sentence)
    || normalizeProductionV1(input.learner_choice.second_sentence) === normalizeProductionV1(input.first_sentence))) invalid("independentSecondAttempt", "$.learner_choice.second_sentence");
  return input;
}
const words = (value: string) => value.match(/[\p{L}\p{N}]+/gu) ?? [];
function obviousLeak(text: string, input: EvaluationInput): boolean {
  // Best-effort disclosure signals, not a semantic guarantee. Unquoted prose
  // is not a correction merely because of its opening words or sentence shape.
  if (/```|\bcorrected\s+(?:sentence|version)\s*:|\brewrite\s+(?:it\s+)?as\b|\breplace\b.{0,100}\bwith\b|\b(?:use|write|say|try)\s+["“']/iu.test(text)) return true;
  const target = normalizeProductionV1(input.target_word);
  const sentenceLike = (candidate: string) => words(candidate).length >= 4 && normalizeProductionV1(candidate).includes(target) && /[.!?]["'”’)\]]*\s*$/u.test(candidate);
  for (const match of text.matchAll(/["“]([^"”\n]+)["”]/gu)) if (sentenceLike(match[1])) return true;
  const source = input.context?.source_example;
  return Boolean(source && words(source).length >= 4 && normalizeProductionV1(text).includes(normalizeProductionV1(source)));
}
export function parseEvaluation(value: unknown, input: EvaluationInput): Evaluation {
  const result = evaluationSchema.parse(value);
  const leak = [result.reason, ...result.hints].findIndex(text => obviousLeak(text, input));
  if (leak >= 0) invalid("obviousCorrectionLeak", leak === 0 ? "$.reason" : `$.hints[${leak - 1}]`);
  return result;
}
export function parseCorrection(value: unknown, input: CorrectionInput): Correction {
  const result = correctionSchema.parse(value);
  const fence = [result.corrected_version, result.explanation, result.pattern ?? "", result.alternative ?? ""].findIndex(text => text.includes("```"));
  if (fence >= 0) invalid("codeFence", `$.${["corrected_version", "explanation", "pattern", "alternative"][fence]}`);
  if (input.learner_choice.kind === "no_correction_needed" && result.corrected_version !== input.first_sentence) invalid("unnecessaryScore2Rewrite", "$.corrected_version");
  return result;
}
