import type { CoachEngine, CoachResult, Correction, Evaluation } from "../src/features/coach/engine/contracts.ts";
import { VERSIONS, PROMPT_VERSIONS } from "../src/features/coach/engine/config.ts";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { createFakeProvider } from "../src/features/coach/engine/fake.ts";
import { CANDIDATES, DATASET_VERSION } from "./dataset/candidates.v1.ts";
import type { CandidateCase } from "./dataset/candidates.v1.ts";

// Reusable injection point for a later separately approved adapter/evaluation.
// The present CLI supplies only exact offline fixtures. This report deliberately
// never promotes any label or reports educational quality as passed.
export async function runContractCases(cases: readonly CandidateCase[], engineForCase: (candidate: CandidateCase) => CoachEngine) {
  if (new Set(cases.map(candidate => candidate.id)).size !== cases.length) throw new Error("Evaluation case IDs must be unique.");
  const results = [];
  for (const candidate of cases) {
    const engine = engineForCase(candidate);
    const result: CoachResult<Evaluation | Correction> = candidate.operation === "evaluate" ? await engine.evaluate(candidate.input) : await engine.correct(candidate.input);
    const passed = candidate.expected.kind === "failure" ? !result.ok && result.error.code === candidate.expected.code
      : result.ok && (candidate.operation !== "evaluate" || ("score" in result.data && result.data.score === candidate.expected.provisional_score));
    results.push({ id: candidate.id, operation: candidate.operation, tags: candidate.tags, passed,
      outcome: result.ok ? "validated_output" : result.error.code,
      fixture_score: result.ok && "score" in result.data ? result.data.score : null,
      provenance: { mode: result.meta.mode, provider: result.meta.provider, model: result.meta.model,
        engine_version: result.meta.engine_version, prompt_version: result.meta.prompt_version, rubric_version: result.meta.rubric_version, schema_version: result.meta.schema_version } });
  }
  return {
    report_schema: "coach.contract-report.v1", dataset_version: DATASET_VERSION,
    versions: { ...VERSIONS, prompts: { ...PROMPT_VERSIONS } },
    software_contract: { cases: cases.length, passed: results.filter(result => result.passed).length, failed: results.filter(result => !result.passed).length },
    labels: { synthetic: cases.filter(candidate => candidate.origin === "synthetic").length, provisional: cases.filter(candidate => candidate.label_status === "provisional_not_human_reviewed").length, human_reviewed: 0 },
    educational_quality: { status: "not_run", reason: "Offline fixtures test software contracts. Candidate labels have not been independently human-adjudicated.",
      exact_score_agreement: null, severe_reversals: null, linguistic_hint_leak_rate: null, meaning_preservation: null },
    results,
  };
}
export function runOfflineEvaluation(cases: readonly CandidateCase[] = CANDIDATES) {
  return runContractCases(cases, candidate => createCoachEngine(createFakeProvider([{ operation: candidate.operation, input: candidate.input, output: candidate.fixture_output }])));
}
