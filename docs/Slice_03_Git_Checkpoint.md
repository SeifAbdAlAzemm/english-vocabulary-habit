# Slice 03 Git checkpoint

This checkpoint groups the accepted Slice 03 and Admin work on `master`, starting at `2b922ab59d23862f5a022936df7bccb9afb1098d`. No Slice 04 implementation is included.

The initial index was empty. All proposed files were read for secret/private-value patterns, compared in memory with local private environment values and record/request identifiers, and reviewed for machine-specific configuration. No keys, passwords or private identifiers were found. Exact actual-record text was removed from the pilot narrative; retained executable English examples are authored, non-sensitive synthetic fixtures. Raw private acceptance exports/screenshots are excluded.

The generated offline report is ignored and retained locally; versioned source datasets, synthetic fixtures, grading/review assets and the deterministic runner are included in the implementation commit. No test/runtime dependency on the new docs requires merging the two groups.

The staged whitespace check found one extra blank line at the end of the synthetic review worksheet. Only that terminal empty line was removed; case content, proposed labels and blank reviewer fields were preserved.

## Commit 1

`feat(slice-03): implement AI coach, learning wizard and admin settings`

- `.gitignore`
- `evals/GRADING_GUIDE.md`
- `evals/README.md`
- `evals/dataset/candidates.v1.ts`
- `evals/harness.ts`
- `evals/review/README.md`
- `evals/review/REVIEW_WORKSHEET.md`
- `evals/review/candidates.v1.json`
- `evals/run.ts`
- `package-lock.json`
- `package.json`
- `scripts/audit-e2e-local.mjs`
- `scripts/coach-local.mjs`
- `scripts/openrouter-acceptance.mjs`
- `scripts/pilot-acceptance.mjs`
- `scripts/pilot-local.mjs`
- `src/app/actions.ts`
- `src/app/admin/loading.tsx`
- `src/app/admin/page.tsx`
- `src/app/page.tsx`
- `src/app/review-actions.ts`
- `src/app/session/page.tsx`
- `src/app/words/page.tsx`
- `src/components/review-panel.tsx`
- `src/components/session-editor.tsx`
- `src/components/session-history.tsx`
- `src/components/shell.tsx`
- `src/components/word-reviews.tsx`
- `src/features/admin/actions.ts`
- `src/features/admin/authorization.ts`
- `src/features/admin/configuration.ts`
- `src/features/admin/metadata.ts`
- `src/features/admin/panel.tsx`
- `src/features/admin/store.ts`
- `src/features/admin/test-metadata.ts`
- `src/features/admin/usage.ts`
- `src/features/coach/actions.ts`
- `src/features/coach/contracts.ts`
- `src/features/coach/day7-panel.tsx`
- `src/features/coach/engine/config.ts`
- `src/features/coach/engine/contracts.ts`
- `src/features/coach/engine/fake.ts`
- `src/features/coach/engine/index.ts`
- `src/features/coach/engine/llm.ts`
- `src/features/coach/engine/prompts/correct.v1.ts`
- `src/features/coach/engine/prompts/evaluate.v1.ts`
- `src/features/coach/engine/prompts/rubric.v1.ts`
- `src/features/coach/engine/validate.ts`
- `src/features/coach/mock-fixtures.ts`
- `src/features/coach/offline-config.ts`
- `src/features/coach/openai-provider.ts`
- `src/features/coach/openrouter-catalog.ts`
- `src/features/coach/openrouter-provider.ts`
- `src/features/coach/panel.tsx`
- `src/features/coach/pilot-config.ts`
- `src/features/coach/pilot-policy.ts`
- `src/features/coach/pilot-runtime.ts`
- `src/features/coach/repository.ts`
- `src/features/coach/route-selection.ts`
- `src/features/coach/service.ts`
- `src/features/learning/actions.ts`
- `src/features/learning/contracts.ts`
- `src/features/learning/repository.ts`
- `src/features/learning/summary.tsx`
- `src/features/learning/wizard.tsx`
- `src/features/learning/workflow.ts`
- `src/lib/local-postgres.mjs`
- `src/lib/model.ts`
- `src/lib/production-comparison.ts`
- `src/lib/reviews.ts`
- `supabase/migrations/20261120000100_vertical_slice_03_persistence.sql`
- `supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql`
- `tests/admin.test.mjs`
- `tests/coach.test.mjs`
- `tests/concurrency/postgres.test.mjs`
- `tests/day0-security.test.mjs`
- `tests/day0-service.test.mjs`
- `tests/day7.test.mjs`
- `tests/e2e/slice.spec.ts`
- `tests/engine-boundary.test.mjs`
- `tests/engine-evals.test.mjs`
- `tests/engine.test.mjs`
- `tests/fixtures/coach-local.sql`
- `tests/fixtures/production-comparison.json`
- `tests/helpers/admin-contract.mjs`
- `tests/helpers/coach.mjs`
- `tests/helpers/database.mjs`
- `tests/helpers/day7-fixtures.mjs`
- `tests/helpers/disposable-coach-stack.mjs`
- `tests/helpers/learning-fixtures.mjs`
- `tests/learning.test.mjs`
- `tests/local/coach.test.mjs`
- `tests/mock-fixtures.test.mjs`
- `tests/openai-provider.test.mjs`
- `tests/openrouter-provider.test.mjs`
- `tests/runtime/admin.test.mjs`
- `tests/runtime/coach.test.mjs`
- `tests/runtime/dashboard.test.mjs`
- `tests/runtime/day7.test.mjs`
- `tests/runtime/learning.test.mjs`
- `tsconfig.json`

## Commit 2

`docs(slice-03): document implementation, audit and local AI pilot`

- `docs/Admin_AI_Configuration.md`
- `docs/Codex_Vertical_Slice_03_Kickoff.md`
- `docs/Real_AI_Local_Pilot.md`
- `docs/Slice_03_Git_Checkpoint.md`
- `docs/Vertical_Slice_03_Day0_Mock_Case_Fix_Report.md`
- `docs/Vertical_Slice_03_Milestone_02_Hardening_Report.md`
- `docs/Vertical_Slice_03_Milestone_02_Implementation_Report.md`
- `docs/Vertical_Slice_03_Milestone_03_Implementation_Report.md`
- `docs/Vertical_Slice_03_Milestone_04_Implementation_Report.md`
- `docs/Vertical_Slice_03_Milestone_05_Implementation_Report.md`
- `docs/Vertical_Slice_03_Milestone_06_Implementation_Report.md`
- `docs/Vertical_Slice_03_Milestone_07A_Audit_Report.md`
- `docs/Vertical_Slice_03_Milestone_07A_Change_Manifest.md`
- `docs/Vertical_Slice_03_Milestone_07A_Owner_Checklist.md`
- `docs/Vertical_Slice_03_Product_Architecture_Decisions.md`
- `docs/Vertical_Slice_03_Real_Model_Quality_Gates.md`
- `docs/Vertical_Slice_03_Release_Plan.md`

## Deliberate exclusions

- `.env*` except the pre-existing placeholder `.env.example`: credentials, private owner configuration, process metadata, audit scratch files and runtime captures. No private artifact is deleted.
- `test-results/`: raw acceptance reports/screenshots and private test evidence.
- `evals/reports/offline-contract.v1.json`: regenerable synthetic contract output, unnecessary for running the harness.
- `.next/`, `.next-runtime-test/`, `node_modules/`, `next-env.d.ts`, `*.tsbuildinfo`, and Supabase `.temp/` / `.branches/`: generated or machine-local state.
- Private database/configuration backups outside the source tree remain private and untouched.

## Verification and deployment boundary

Fresh post-commit checks are reported in the checkpoint delivery, separately from the historical milestone results. No live generation is part of those checks. No application/hosted migration, dependency change, database reset, push or Slice 04 work is authorized by this checkpoint.

A source checkout does not recreate the existing local Auth owner, private credentials, database evidence, `vocabulary.coach_route` or matching private policy. Required explicit setup and the limitations of the legacy bootstrap are documented in [Admin AI configuration](Admin_AI_Configuration.md#local-setup-is-separate-from-a-git-checkout). Migration files still fail closed by default. This is a personal local-use checkpoint, not hosted deployment or validated educational quality.
