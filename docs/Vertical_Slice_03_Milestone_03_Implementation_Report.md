# Slice 03 — Milestone 3: offline AI Coach Engine

Date: 20 November 2026. Scope: reusable engine, offline fixtures, quality-harness foundation and software verification only. Milestone 2 hardening is accepted for progression. Day 0 service/actions/UI integration and Milestone 4 are not started.

## Architecture and public contracts

The engine lives in `src/features/coach/engine/`. It has no Next.js, Supabase, UI, authentication, filesystem, environment-variable or network dependency. Its sole external source dependency is the existing pure `production-comparison.ts` utility, reused for normalized second-attempt comparison. An AST-based test traverses that dependency too and rejects forbidden imports/capabilities, application identifiers and dynamic dependency loading.

Public operations:

```ts
interface CoachEngine {
  evaluate(input: EvaluationInput): Promise<CoachResult<Evaluation>>;
  correct(input: CorrectionInput): Promise<CoachResult<Correction>>;
}

const engine = createCoachEngine(callStructured, optionalOfflineLimits);
```

`EvaluationInput` contains `purpose` (day0/day7), `target_word`, exact `first_sentence`, and optional linguistic context (`meaning`, `part_of_speech`, `source_example`). Identifying or unrelated properties are rejected, not silently forwarded.

`Evaluation` contains only `score: 0|1|2`, concise `reason`, zero to two `hints`, and controlled `issues`. Tags match the accepted persistence contract: meaning, missing_target, part_of_speech, collocation, grammar, naturalness, ambiguous.

`CorrectionInput` is Day 0 only and adds `accepted_evaluation` plus one explicit `learner_choice`:

- `second_attempt` with a nonempty independent `second_sentence`;
- `cant_correct` without a second sentence;
- `no_correction_needed`, permitted only with accepted score 2, without a fabricated second sentence.

Prior hints come from the supplied accepted evaluation, avoiding a second contradictory hint source. Correction returns `corrected_version`, `explanation`, and optional `pattern`/`alternative`. It cannot emit a new score or replace the supplied evaluation. For no-correction acknowledgment, the primary version must exactly retain the original, including formatting; explanation remains required. Optional unrelated grammar discussion must not become a retroactive target-word downgrade.

The engine validates the supplied linguistic/gate shape. It cannot establish that an evaluation or choice was actually accepted/persisted, belongs to this learner/word, or is authorized. That remains the application/database responsibility under Milestone 2. The engine is stateless and performs no official-result commit, claim, daily-budget calculation, review scheduling or session completion.

The exported convenience `evaluate` and `correct` functions use an unavailable default provider. A real key in the environment does not select an adapter. No default fake grade is generated.

## Runtime schemas and validation

`contracts.ts` contains public TypeScript contracts and immutable JSON-schema definitions. A small dependency-free validator implements only the schema vocabulary actually used: closed objects, required properties, strings, integer enums/ranges, arrays, uniqueness and discriminated alternatives. The same definitions drive input/output runtime validation and the structured request's output schema. Exported schemas and their nested definitions are frozen to prevent accidental weakening.

This is not a general JSON Schema library and makes no claim of compatibility with an unconfigured provider's strict-schema dialect. A future SDK adapter must verify supported schema features, optional-field representation and refusal/incomplete behavior before live use. Optional correction fields are omitted when unused; no adapter is installed here.

Bounds include target 100 characters, first/second/context text up to 5000, reason 600, each hint 240 (maximum two), correction/alternative 5000, explanation 1200 and pattern 600. These output bounds fit the existing database caps. Returned usage counters must be finite nonnegative safe integers within the schema bound; unknown metadata fields cannot override engine versions.

Deterministic semantic checks include normalized identical/empty second-attempt rejection, score-2 acknowledgment eligibility, Day +7 correction rejection, exact primary preservation for score-2 acknowledgment, and obvious Stage 1 answer-leak patterns. Correction fields are structurally forbidden during Stage 1, including nested extra fields. Both reasons and hints are checked for explicit replacement instructions, common full-sentence/quoted repair patterns and full source-example echoes.

These checks cannot establish linguistic correctness, preserve meaning semantically in all cases, or detect every disguised answer. They can produce false positives. In particular, a valid JSON score is not evidence of correct target-word judgment, and pattern matching is not a guarantee of non-leaking hints. Human-reviewed real-model evaluations remain mandatory before educational quality is considered passed.

## Versioned prompts and untrusted data

- Engine: `coach.engine.v1`.
- Schema: `coach.schema.v1`.
- Rubric: `production.rubric.v1`.
- Prompts: `coach.evaluate.v1` and `coach.correct.v1`.

The rubric specifies target-only scoring, legitimate alternative meanings/inflections, appropriate simple sentences, and no penalty for unrelated grammar imperfections. Meaning notes are fallible context. Ambiguity uses the controlled tag rather than an undocumented grading rule.

Stage 1 explicitly forbids early corrections and exact replacement phrases. Stage 2 consumes the original assessment and learner choice, asks for minimal meaning-preserving feedback, and acknowledges what the second attempt fixed or missed. It never invokes evaluation again.

Instructions are fixed strings; learner content is serialized separately as `input_json`. Embedded commands, role delimiters, URLs and JSON fragments remain data. No prompt, sentence, provider exception text or key is logged by the engine. The injection-shaped tests prove channel separation and schema behavior, not resistance of a real model that has never been run.

## Structured-call seam, fake provider and failures

`CallStructured` receives an operation, schema name/JSON schema, fixed instructions, serialized linguistic data, output-token ceiling and AbortSignal. It returns a structured reply or typed provider failure. There is one function seam, not a provider framework or dependency-injection container.

`llm.ts` deliberately throws configuration_missing. `createFakeProvider` is an explicit exact-fixture lookup. It snapshots fixture inputs/outputs, rejects ambiguous duplicate fixtures, returns cloned stable outputs, and fails configuration_missing for unknown inputs. It does not use a heuristic to invent grades. Fake provenance is labeled mock with provider `deterministic_fake` and model `fixture_lookup.v1`; neither names a real configured model. Failure fixtures carry mock provenance when available.

Results are discriminated `ok:true` data or `ok:false` error with call metadata. Errors include timeout, rate_limited, provider_unavailable, refusal, incomplete, invalid_output and configuration_missing, plus invalid_input for rejected caller data. Unexpected exceptions are mapped to generic messages; raw exception messages are not returned. Malformed replies/JSON, invalid semantic output and unsupported metadata never become successful feedback.

There is one seam invocation at most and no automatic retry. A finite timer races stalled providers and aborts their signal; late results are ignored. A future adapter must honor the signal to release its own resources. A non-cooperative in-process promise can outlive the deadline; this milestone does not claim cancellation of external billing.

Offline defaults are 2000 ms, 800 maximum output tokens and 24000 response characters, with bounded test overrides. These are synthetic software limits, not approved live model, hosting, retry or spend settings. Metadata includes operation, versions, actual returned mock provider/model, invocation count, monotonic latency and request ID/token usage when returned. Unknown provider/model remain null rather than fabricated. Invocation count describes the seam, not proof of a billable request.

No database policy was enabled. All three migrations, including the still-unapplied Slice 03 migration, remain untouched by this milestone.

## Evaluation candidates and instructions

`evals/dataset/candidates.v1.ts` contains exactly 40 synthetic candidate cases: 28 ordinary Stage 1 cases, eight Stage 2 cases and four injected provider-output contract faults. They cover correct/incorrect usage, missing words, meaning/POS/collocation errors, borderline and alternative uses, unrelated grammar/spelling, mixed language, copied historical source text, prompt injection, partial/successful second attempts and score-2 acknowledgment.

Every case is marked `provisional_not_human_reviewed`; human-reviewed/golden count is zero. Provisional labels and fake output scores are separately supplied. Borderline examples explicitly identify where a human could disagree, such as context-dependent verb combinations. No private learner sentence was used as a committed fixture.

`evals/GRADING_GUIDE.md` defines anchors, independent review/adjudication, hint/correction review dimensions and the future real-model gate. The golden set does not yet exist. No statistically reliable accuracy or independent human agreement is claimed.

Run:

```powershell
npm run eval:offline
npm.cmd run eval:offline -- --out evals/reports/offline-contract.v1.json
```

In PowerShell, `npm.ps1` consumed the argument separator during the first save-report attempt. `npm.cmd` and direct `node --experimental-strip-types evals/run.ts --out ...` were verified alternatives. No package changes or installation were needed for that shell behavior.

The saved report is deterministic across runs: it excludes variable timing/timestamps and includes versions, per-case validated outcomes, provisional status and mock provenance. It reports 40/40 software fixture contracts passed, with educational-quality status `not_run` and null score-agreement, severe-reversal, linguistic-leakage and meaning-preservation measures.

The real-model CLI flag is deliberately refused with exit code 2 before evaluation. The existing `CallStructured` seam and reusable `runContractCases` callback are opt-in extension points for a later owner-approved adapter. No live CLI path, SDK, model choice, credentials or reviewer is configured. Future live provenance/schema support and a reviewed quality report require explicit implementation and version review; the current mock-only report cannot be relabeled as model quality.

## Verification and regression status

Final successful counts and any failed build gate are also recorded in the delivery message. Current software checks:

| Check | Actual outcome |
| --- | --- |
| `npm test` | 91 passed, zero failed/skipped/cancelled: the 69 prior cases plus 22 engine/boundary/harness tests |
| Focused `tests/engine*.test.mjs` | 22 passed |
| Saved offline evaluation | 40/40 mock software contracts passed; human-reviewed labels 0; educational quality NOT RUN |
| Lint / typecheck | Passed, zero lint warnings |
| Production build | Failed twice in Turbopack CSS worker setup, including a retry outside the sandbox |
| Diff / unchanged-scope checks | Performed before delivery; prior application UI/actions, migration files and dependency lockfile not edited |

`npm test` includes the existing in-memory database/upgrade/session/review tests and the accepted Milestone 2 hardening regressions. All default tests remain network-free and key-independent. The native concurrency and authenticated browser suites were not rerun for this isolated engine change; their previous acceptance is not represented as a new pass. No existing local or hosted database was reset or migrated.

### Production-build limitation

Next.js 16.4.6's default Turbopack build panicked while preparing the existing custom CSS-loader worker. The diagnostic states that the child process exited with status 0 before communication was established. Retrying outside the sandbox reproduced the same behavior, so sandbox restrictions alone are not an established cause. No engine module is wired into a route, and no CSS/Next configuration was changed, but a pre-change baseline build was not run in this session; causal independence is not asserted as proven.

The build is not reported as passed. The failure was retained for the AGENTS.md feedback reporting pass, using only anonymized observations. No unrelated UI/configuration workaround or alternate bundler was silently substituted. This build gate remains an owner-review limitation alongside the pending educational-quality gate.

## Changed files in Milestone 3

Created:

- `src/features/coach/engine/contracts.ts`
- `src/features/coach/engine/config.ts`
- `src/features/coach/engine/index.ts`
- `src/features/coach/engine/validate.ts`
- `src/features/coach/engine/llm.ts`
- `src/features/coach/engine/fake.ts`
- `src/features/coach/engine/prompts/rubric.v1.ts`
- `src/features/coach/engine/prompts/evaluate.v1.ts`
- `src/features/coach/engine/prompts/correct.v1.ts`
- `evals/dataset/candidates.v1.ts`
- `evals/harness.ts`
- `evals/run.ts`
- `evals/README.md`
- `evals/GRADING_GUIDE.md`
- `evals/reports/offline-contract.v1.json`
- `tests/engine.test.mjs`
- `tests/engine-boundary.test.mjs`
- `tests/engine-evals.test.mjs`
- `docs/Vertical_Slice_03_Milestone_03_Implementation_Report.md`

Updated:

- `package.json`: adds only the `eval:offline` command in this milestone; no dependency changes.
- `tsconfig.json`: `allowImportingTsExtensions:true` for explicit local `.ts` ESM imports under the existing Node type-stripping test/runner pattern and noEmit configuration.

Pre-existing uncommitted Milestone 1/2 files remain in the working tree; they are not new edits by this milestone. There is no service/repository, Server Action, Session Editor, Review UI or learning-wizard integration.

## Pending gates and explicit boundaries

Before real educational quality is passed: owner-approved model snapshot, adapter/privacy configuration, retries, daily call/spend budgets, timeout/output limits, evaluation allowance and reviewer; independently reviewed labels; then an actual opt-in model evaluation and human hint/correction adjudication. Before application integration: manual Milestone 3 review and explicit next authorization. The production build failure remains reported, not waived.

No live API call, paid evaluation, live provider installation, hosted deployment/connection, migration edit/application, database claim enablement, Git commit or push occurred in this milestone. Stop here for manual review before Day 0 integration.
