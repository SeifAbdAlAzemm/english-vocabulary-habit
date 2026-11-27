# Slice 03 — Day 0 manual acceptance: capitalized mock target

## Finding and failure boundary

The reported sentence is supported. Read-only inspection of the identified **disposable** manual Coach stack found the canonical saved pair:

```text
target: Analysis
first_sentence: My analysis explains the weekly results.
```

`src/app/words/page.tsx`, `src/features/learning/wizard.tsx` and the Coach panel render the saved target directly. This was not a CSS-only capitalization change. The application preserves the user's manually entered target spelling.

`src/features/coach/service.ts` supplies `{ purpose: "day0", target_word: state.word.target, first_sentence: state.word.first_sentence }` after reloading owned evidence following the claim. No source example or other optional context is supplied in this integration. The new service regression captures the structured provider request and confirms `target_word: "Analysis"` and the unchanged sentence.

The original `mock-fixtures.ts` had a lowercase `analysis` input. `engine/fake.ts` sorts object keys for deterministic serialization but does **not** normalize string values. Its complete-input lookup is case-sensitive. Consequently `Analysis` did not match `analysis`.

Both inspected evaluation calls in the user's disposable stack had `status=failed`, `error_class=configuration_missing`, and no score. Their stored mode/provider/model and pinned versions matched:

| Field | Verified value |
| --- | --- |
| mode | `mock` |
| provider | `deterministic_fake` |
| model | `fixture_lookup.v1` |
| engine | `coach.engine.v1` |
| evaluation prompt | `coach.evaluate.v1` |
| rubric | `production.rubric.v1` |
| schema | `coach.schema.v1` |

The disposable policy was enabled and finite: 100 maximum calls, four attempts per stage, zero spend/reservation, 10,000 ms lease, 200 ms timeout and 800 output-token limit. These were the existing synthetic-test settings, not new live approvals. No policy/configuration code or limits were changed for the fix. The recreated authenticated test separately asserts that the protected database fixture marker equals the generated server fixture identity and checks accepted call provenance against the policy.

This establishes the boundary: mock isolation checks and `coach_claim` succeeded; the engine's exact fake-provider lookup returned `configuration_missing`; the service passed that failure to `coach_finish`, which persisted a failed call without an official evaluation. Result acceptance did not reject a successful grade. The user-facing message combines missing configuration and missing fixture cases, which made the lookup failure less obvious.

## Minimal correction

Only the finite synthetic **catalog** gains explicit lowercase, title-case and uppercase target aliases. The complete input for each alias retains the existing evaluation/correction output or classified failure. There is no new grading logic and no general text normalization.

Supported target aliases are `analysis` / `Analysis` / `ANALYSIS`, `derive` / `Derive` / `DERIVE`, and `policy` / `Policy` / `POLICY`. The same helper covers the existing Day +7 synthetic catalog because it uses the identical exact-key mechanism. It adds no Day +7 correction operation.

The pure Coach Engine, fake-provider key algorithm, prompts, rubric, pinned provider/model/version identifiers, service, actions, repository, database RPCs, policy enforcement and accepted results are unchanged. No first sentence or target is rewritten in storage or in the service's linguistic input. Exact first/second sentence, context, accepted-evaluation and learner-choice matching remain in force. Mixed-case targets such as `aNaLySiS`, additional whitespace, changed sentences, unknown targets and unknown second attempts still fail closed.

## Regression evidence

Before the correction, the newly added assertions failed without changing the catalog:

| Run | Result before correction |
| --- | --- |
| Catalog regression | 1 passed, 1 failed, 0 skipped; `Analysis: configuration_missing`. |
| Day 0 service suite | 16 passed, 2 failed, 0 skipped, counting the failed parent; the captured linguistic input was correct, while the capitalized target had no assessment. |
| Real Auth/API/browser Day 0 suite | 12 passed, 2 failed, 0 skipped, counting the failed parent; the recreated UI saved `Analysis`, claimed a call, and persisted `failed/configuration_missing`. |

After the correction, the focused catalog + service run passed **20/20**, with no failed or skipped tests. Final broader verification is recorded below.

Generated local logs are in `.next-runtime-test/day0-case-*-before.log`, `day0-case-focused-after.log`, `day0-case-unit-after.log` and `day0-case-runtime-after.log`. They contain synthetic test evidence; no credentials or claim tokens are intentionally logged.

## Full manual-flow regression

The authenticated browser regression actually enters **Analysis** and the documented sentence through the regular Session UI, hides notes before composing, and saves through the existing authorized operation. It then opens the existing standalone Coach panel and:

1. Requests test evaluation and asserts persisted score **2**, zero hints and matching mock policy/provenance.
2. Reloads and verifies the stored assessment rather than requesting another grade.
3. Chooses **No correction needed** and reloads the persisted choice.
4. Prepares the correction, reloads before reveal, and verifies correction fields remain inaccessible through both protected database read paths.
5. Explicitly reveals the correction and checks the natural version equals the original sentence exactly.
6. Confirms the first evaluation call ID/result, target and original sentence remain unchanged; both accepted calls match the pinned provider and versions.
7. Refreshes and signs out/in, checking no extra evaluation/correction calls and no session evidence mutation.

Other existing authenticated tests continue to cover unknown fixtures, missing policy, timeouts/refusals/malformed output, authorization, duplicate requests, Day +7 and the complete regular-learning wizard.

## Manual retry

Restart `npm run coach:local` using the documented disposable test credentials. The previously running helper was stopped by the product owner with Ctrl+C; the investigation did not terminate it or reset its database. Use a newly generated fixture learner, save target **Analysis** and exactly `My analysis explains the weekly results.`, then follow the seven steps above. Labels remain **Mock / Test Feedback**. The lowercase spelling remains supported too. Unknown text must continue to report unavailable, without a fabricated score.

Existing immutable evidence must never be edited to turn an unsupported original sentence into a supported fixture. A retry of a known saved word uses existing claim/recovery rules and returns an already accepted evaluation if present; finite stage-attempt limits still apply.

## Changed files and verification scope

Relative to the start of this focused investigation:

- `src/features/coach/mock-fixtures.ts`: finite target aliases only.
- `tests/mock-fixtures.test.mjs`: new catalog success/fail-closed regressions.
- `tests/day0-service.test.mjs`: captures canonical capitalized input and checks persisted evaluation.
- `tests/runtime/coach.test.mjs`: reproduces the real saved capitalization and verifies the complete authenticated flow, immutable evidence and pinned accepted-call metadata.
- `docs/Vertical_Slice_03_Milestone_06_Implementation_Report.md`: clarifies the supported aliases in manual instructions.
- `docs/Vertical_Slice_03_Day0_Mock_Case_Fix_Report.md`: this report.

## Final verification

| Command/check | Actual result after correction |
| --- | --- |
| Focused catalog + service tests | 20 passed, 0 failed/skipped. |
| `npm test` | 131 passed, 0 failed/skipped, including the three new counted regression cases. |
| `npm run test:runtime` | 46 passed, 0 failed/skipped, including parent tests: 14 Day 0, 10 dashboard/review/MVD, 12 Day +7 and 10 wizard. |
| `npm run eval:offline` | 40/40 software contracts passed; human-reviewed labels 0, educational quality `not_run`. |
| `npm run lint` | Passed, exit 0. |
| `npm run typecheck` | Passed, exit 0. |
| `npm run build` | Passed, exit 0, existing default Next.js 16.4.6 Turbopack configuration. Compiled in 3.0 s, TypeScript completed in 14.6 s, 8/8 static pages generated and final optimization completed. No initial build failure or artifact quarantine was needed. |
| `git diff --check` | Passed, exit 0; Git printed existing LF/CRLF conversion advisories only. |

The full post-fix runtime run had no transient failures. Existing experimental Node type-stripping/module-type warnings do not represent failed tests; no package configuration was changed to suppress them. Native concurrency and separate local-role suite commands were not rerun in this catalog-only correction. Their accepted M6 results are not presented as new runs. The executed runtime suite independently exercises actual local roles, restricted read/write paths, claims, duplicate requests and stale lease handling.

Isolation checks verify a local Docker daemon, freshly generated project/fixture identities, non-default loopback API/database ports, both Slice 03 migrations and the protected finite fixture policy before exercising Auth/API/SQL. After the full runtime run, Docker inventory contained only the six original application containers and no generated Coach stacks. The original local application database was not reset or used for mock calls.

The focused preflight hash snapshot confirms exactly four modified and two new source/document files, as listed above, with no removals. All other existing source files, the pure engine, four migrations, package/lockfiles and build configuration remain unchanged. The snapshot and sanitized test/build logs are generated artifacts under `.next-runtime-test/`; they are not application source changes.

The manual acceptance blocker is resolved in the recreated authenticated local flow. Restart the disposable helper to use the updated catalog, then perform the product-owner recheck above. Generalized linguistic grading, arbitrary spelling/case normalization and real-model educational quality remain outside this fix. No new qualifying Next.js feedback issue was observed during this pass.

No dependencies, database migrations, build configuration, Hosted Supabase data, original learner evidence or engine contracts were changed. No real provider calls, paid calls, deployment, commits or pushes occurred. Milestone 7A was not started.
