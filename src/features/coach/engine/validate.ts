import { normalizeProductionV1 } from "../../../lib/production-comparison.ts";
import { ContractError, correctionInputSchema, correctionSchema, evaluationInputSchema, evaluationSchema } from "./contracts.ts";
import type { Correction, CorrectionInput, Evaluation, EvaluationInput } from "./contracts.ts";

function invalid(rule: string): never { throw new ContractError([{ path: "$", rule }]); }
export function parseEvaluationInput(value: unknown): EvaluationInput { return evaluationInputSchema.parse(value); }
export function parseCorrectionInput(value: unknown): CorrectionInput {
  const input = correctionInputSchema.parse(value);
  if (input.learner_choice.kind === "no_correction_needed" && input.accepted_evaluation.score !== 2) invalid("score2Acknowledgment");
  if (input.learner_choice.kind === "second_attempt" && (!normalizeProductionV1(input.learner_choice.second_sentence)
    || normalizeProductionV1(input.learner_choice.second_sentence) === normalizeProductionV1(input.first_sentence))) invalid("independentSecondAttempt");
  return input;
}
const words = (value: string) => value.match(/[\p{L}\p{N}]+/gu) ?? [];
function obviousLeak(text: string, input: EvaluationInput): boolean {
  if (/```|\bcorrected\s+(?:sentence|version)\s*:|\brewrite\s+(?:it\s+)?as\b|\breplace\b.{0,100}\bwith\b|\b(?:use|write|say|try)\s+["“']/iu.test(text)) return true;
  const target = normalizeProductionV1(input.target_word);
  const sentenceLike = (candidate: string) => words(candidate).length >= 4 && normalizeProductionV1(candidate).includes(target) && /[.!?]\s*$/u.test(candidate);
  if (sentenceLike(text) && /^(?:I|We|You|He|She|They|My|Our|The|A|An)\b/u.test(text)) return true;
  for (const match of text.matchAll(/["“]([^"”\n]+)["”]/gu)) if (sentenceLike(match[1])) return true;
  const source = input.context?.source_example;
  return Boolean(source && words(source).length >= 4 && normalizeProductionV1(text).includes(normalizeProductionV1(source)));
}
export function parseEvaluation(value: unknown, input: EvaluationInput): Evaluation {
  const result = evaluationSchema.parse(value);
  if ([result.reason, ...result.hints].some(text => obviousLeak(text, input))) invalid("obviousCorrectionLeak");
  return result;
}
export function parseCorrection(value: unknown, input: CorrectionInput): Correction {
  const result = correctionSchema.parse(value);
  if ([result.corrected_version, result.explanation, result.pattern ?? "", result.alternative ?? ""].some(text => text.includes("```"))) invalid("codeFence");
  if (input.learner_choice.kind === "no_correction_needed" && result.corrected_version !== input.first_sentence) invalid("unnecessaryScore2Rewrite");
  return result;
}
