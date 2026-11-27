# Slice 03 — Milestone 5 Implementation Report

Date: 20 November 2026. Scope: Day +7 independent production and explicit Stage 1 evaluation, using deterministic offline fixtures only. Awaiting product-owner manual review. Decisions D01–D09 remain authoritative. No Milestone 6 work is included.

## Implemented behavior

The existing review interface now submits through `record_review_checked` and resumes through `save_review_production`. Both are existing trusted Slice 03 RPCs. Their structured outcomes (`saved`, `missing`, `production_rejected`, `near_confirmation_required`) are handled explicitly. The application does not classify production for the database.

Recall is persisted before production checking. A rejected candidate leaves its original attempt, Remembered/Forgot result, action dates and any Forgot remedial intact. Recovery pivots the editor draft to the saved attempt ID, preserving the editable candidate across reload. It never asks for another official recall. Accepted production preserves the original submitted text, including whitespace. Changing an unaccepted candidate clears the current warning; SQL checks the next submission again.

Exact and normalized copies of either the Day 0 sentence or source example are rejected on initial and recovery paths. Near matches show a neutral warning without exposing either reference. Only the explicit **Continue with this independent sentence** action supplies confirmation to the trusted RPC; SQL still recomputes the classification, so confirmation cannot override an exact/normalized rejection. The accepted check and its confirmation timestamp are persisted. A warning itself need not survive reload: its candidate does, and resubmission reconstructs the warning before confirmation.

Production is required before answer reveal and acknowledgment. The existing reveal → answer-check → review/session completion behavior remains independent of evaluation. No changes were made to the SQL completion predicates, calendar rules, milestone schedule, MVD gates, timers, or the Session Editor.

After answer check, the Review panel offers **Day +7 production assessment**. My Words → **Review schedule & immutable first attempts** exposes the same panel for a saved checkpoint-7 production, including historical completed reviews. Loading a panel is read-only; only **Request Day +7 test evaluation** can annotate/open/claim/evaluate. A pending score is explicitly unscored, never zero. All feedback is marked **Mock / Test Feedback**.

## Separate workflow axes

| Axis | Allowed transitions | Failure/recovery |
| --- | --- | --- |
| Review | Recall → accepted independent production → answer reveal → answer check | Copy rejection/missing production retains recall/remedial and an editable draft; reveal/check are blocked until production exists. |
| Near-match production | Warning → fresh candidate, or explicit confirmation → accepted production | Reload retains the draft; SQL rechecks every candidate and confirmation. |
| Evaluation | Saved eligible production → explicit request → exclusive claim → accepted first Stage 1 result | Running, unavailable, timeout, refusal, rate limit, missing fixture and failed commit remain unscored. Refresh/retry reloads committed state; expired claims can be recovered within finite limits. |
| Historical evaluation | Existing checkpoint-7 production → explicit request → append-only integrity annotation → same evaluation path | Original production, recall, reveal/check, session, schedule and dates remain unchanged; suspected copying does not undo completion or alter metrics. |

There is no Day +7 learner-choice, second-attempt, correction, or correction-reveal path. Request parsing, service guards, repository methods and the existing SQL stage guards all reject Stage 2. Evaluation creates no review attempts or replacement production. Existing `review_productions.evaluation_state` is retained as historical compatibility data; accepted grades live in Coach persistence and the panel reads that authority.

## Boundaries and authorization

- `day7CoachAction` authenticates through `requireLearner()`, strictly accepts `load`/`evaluate`, and derives owner identity from authentication. Owner overrides, scores, comparison classifications, correction payloads and extra fields are rejected.
- The existing pure service orchestrator is shared with Day 0. It receives purpose `day7`, opens/reuses the workflow, claims, invokes the unchanged engine outside a database transaction, validates provenance, commits through the trusted RPC, then reloads. It never returns an uncommitted engine result. Accepted-result retries skip the engine.
- The server-only repository loads the canonical `review_productions.first_sentence`, target and owning session through the authenticated client. Eligibility requires the actual matching checkpoint-7 obligation by owner/word/scheduled date. A production row alone, including Extra Practice, cannot establish eligibility.
- Existing restricted `coach_open`, `coach_claim`, `coach_finish` and `annotate_production` RPCs perform privileged writes. Every privileged call rechecks ownership and the protected disposable-fixture marker. The marker is obtained through the existing owner-checked `coach_day0_state` snapshot; its other Day 0 content is discarded and never used as Day +7 engine input.
- Authenticated reads use RLS and `coach_results`. Lease tokens, claim internals and service credentials never enter the public DTO. The view grants model/prompt/rubric/schema provenance but not `engine_version`; the DTO reports that field as unknown (`null`), while the accepted immutable call stores the actual version. No permissions were broadened to populate it.
- Existing unique indexes, stage guards, immutable-result triggers, owner budget locking, leases and trusted-result commits are reused without modification. Duplicate requests converge on the first accepted result. A successful commit with a lost response is resolved by reading persisted state; failed commits never produce an official score. Late stale commits are rejected.

**Database impact: none.** No migration was added or edited. Both deployed Slice 01/02 migrations and both accepted Slice 03 migrations are byte-for-byte unchanged from this milestone's preflight snapshot. The existing application database and Hosted Supabase were not upgraded or configured for mock calls.

## Copy-check contract and historical preservation

Normalization remains the accepted v1 implementation in `src/lib/production-comparison.ts` and the Slice 03 SQL: NFKC, specified quote/dash mapping, ASCII lowercase, explicit Unicode whitespace collapse/trim, then terminal ASCII `. ! ?` removal. Internal punctuation and accepted original text are preserved. Near matching uses the existing minimum token count and edit-similarity threshold; it warns rather than deciding semantic equivalence. Application/database shared vectors and all existing insertion-path tests remain in the regression suite.

Historical fixtures are deliberately created using only deployed Slice 01/02 schema and real local Auth first. The exact existing Slice 03 migrations are then applied to that disposable stack, PostgREST is reloaded, and baseline evidence snapshots are compared. Annotation is append-once per existing comparison version, with actual check time. Existing new-production checks, including near-confirmation evidence, are retained. An exact-copy historical fixture may receive a linguistic mock score, accompanied by its copy annotation; the score does not certify independent authorship.

## Disposable local setup and isolation

`tests/helpers/disposable-coach-stack.mjs` retains the established M4 safety boundaries: a local Docker daemon, randomly named `coach-m4-<24 hex>` project, a new temporary work directory and separate random API/database/shadow ports excluding the original application ports. The existing application environment files are not edited. Keys are generated for the fixture stack, held only in its process environment, and redacted from test errors. Runtime tests override the endpoint and credentials with those fixture values.

Every fixture proves the migration's `coach_private.policy()` starts as `{}` and verifies the Slice 03 table/security RPC exist before configuring claims. Only the generated disposable database receives the finite mock policy: mock provider/model and pinned versions, 100 calls, four attempts per stage, 10-second leases, 200-ms engine timeout, 800 output tokens and zero monetary allowance/reservation. These are synthetic test settings, not approved live settings. The app independently rejects production mode and checks loopback URL, explicit offline enablement, exact protected fixture marker and the local server-only credential. A real API key cannot select another provider: actions instantiate the deterministic fake directly.

Unknown exact sentence fixtures fail unavailable/configuration-missing with no score. No production mock enablement or live provider configuration was introduced. Cleanup stops only each generated project/server and verifies its containers are gone. The dashboard runtime suite now also uses the disposable full-schema helper; it no longer risks testing the new RPC path against the original application's missing Slice 03 schema.

The final read-only Docker listing contained only the six original application-stack containers; no generated Coach fixture container remained. The original stack remained running. Test logs and both preserved generated-output backups were retained.

## Verification

| Check | Actual result |
| --- | --- |
| `npm test` | 121 passed, 0 failed, 0 skipped (45 top-level tests including nested cases). |
| `npm run test:concurrency` | 41 passed, 0 failed, 0 skipped, using native two-connection PostgreSQL transactions. |
| `npm run test:database:local` | 1 passed, 0 failed, 0 skipped; real local roles and zero strict `plpgsql_check` findings in a separately created/disposed database. |
| `npm run test:runtime` | Final combined run: 36 passed, 0 failed, 0 skipped (14 Day 0, 10 dashboard/review/MVD, 12 Day +7, including parent tests); all stacks contained the full current schema. |
| Focused Day 0 runtime recheck | 14 passed, 0 failed, 0 skipped, on another fresh full-schema Auth/API fixture stack. |
| `npm run eval:offline` | 40/40 software-contract cases passed; zero human-reviewed labels, educational model quality not run. |
| `npm run lint` | Passed, exit 0. |
| `npm run typecheck` | Passed, exit 0. |
| `npm run build` | Two consecutive unchanged Turbopack builds passed after generated-artifact recovery; compilation, TypeScript, 8/8 static pages and final optimization completed. |
| `git diff --check` | Passed, exit 0; Git emitted LF/CRLF advisory messages only. |

Earlier verification attempts were not all green. The first full unit run had 120 passes/1 failure: an existing fail-closed CLI child process exited with Windows status `0xC0000409` rather than its expected code 2. Its focused rerun and the final full run passed unchanged; the cause of that transient process exit is unproven. A later full unit run had 119 passes/2 failures (one child plus its parent): the new active-lease assertion incorrectly assumed a 100-ms lease could not expire under parallel load. The test now uses the normal lease for its in-progress assertion and a separate deliberately expired provider-result commit; production logic is unchanged.

The initial sandboxed production build, then its unsandboxed retry using the same generated output, failed during CSS-worker startup: `node process exited before we could connect to it with exit code: 0`. No project Next process remained. Following the previously authorized artifact-recovery procedure, `.next` was moved to a preserved local backup under the operating system's temporary directory (the machine-specific private path is omitted from this versioned report). Two unsandboxed builds then passed without a source/configuration/dependency change. The generated-state/environment relationship is supported by this comparison; the worker's internal root cause remains unproven. The earlier build-gate backup was also retained. No backup was removed.

Generated CSS verification found all five root-layout rules (`h-full`, `min-h-full`, `flex`, `flex-col`, `antialiased`), no unresolved Tailwind import/`@theme`/`@tailwind` directives, preserved background/foreground custom tokens and their body mappings. No new computed-style browser claim is made for this milestone; the existing accepted build-gate computed-style verification remains the prior baseline.

Initial Day +7 browser runs exposed test synchronization issues and an unstable textarea accessible name after draft recovery. Both review textareas now have the explicit accessible name `New independent sentence`; the tests wait for persisted actions/load outcomes and intercept only the intended evaluation action. Subsequent full runtime runs had 34 passes/2 failures (one child plus parent) because the old review regression expected the retired `Pending evaluation` label. Its assertion now verifies the canonical saved production followed by the separate `Unscored` panel, retaining its completion/Extra Practice checks. Once every dashboard child passed, the old individual-user teardown exposed a hook-order error: it called Auth after the new disposable stack's cleanup had stopped that endpoint. The dashboard harness now leaves user cleanup to the verified whole-stack teardown, matching the other fixture suites. Sandbox-only attempts that could not access Docker/Supabase CLI's local telemetry file were rerun with the required local permissions, not counted as passes.

The first full run after that teardown correction had 34 passes/2 failures (one existing Day 0 child plus its parent); the entire Day +7 suite and the corrected dashboard suite passed. The existing Day 0 score-0 recovery test did not find its initial feedback-request button within its five-second UI wait. That same case passed in earlier full runs, the unchanged focused 14/14 Day 0 recheck, and the final combined 36/36 run. No timeout was increased and no assertion removed. The cause of this intermittent initial-panel failure remains unproven; it is retained here despite the final passing result.

Coverage includes real Auth/HTTP Server Actions, native PostgreSQL roles, unchanged source evidence, exact/normalized source copying, near-confirmation persistence, partial production recovery, completed historical upgrade fixtures, sign-out/sign-in, unknown fixtures, timeout/unavailability, duplicate browser tabs, expired/stale claims and Day +7 Stage 2 denial. SQL-backed service tests cover scores 0/1/2, commit failure/lost commit response and engine-input purpose; native two-connection tests exercise concurrent Day +7 claims and commits. Existing Day 0, review, MVD, schedule, authorization and normalization regressions remain required.

## Local manual acceptance

Prerequisites: existing dependencies, Docker Desktop/local Linux daemon, free port 3002, and sufficient permissions for the existing Supabase CLI and temporary fixture directory. Do not run this against an application or hosted endpoint. The helper generates the endpoint/schema/policy itself. Stop any earlier helper using its own Ctrl+C before starting another.

In PowerShell, choose your own synthetic credentials (do not paste real passwords or API keys):

```powershell
$env:COACH_TEST_EMAIL = 'day7-review@example.test'
$testCredential = Read-Host 'Choose a disposable test password (at least 8 characters)' -AsSecureString
$env:COACH_TEST_PASSWORD = [System.Net.NetworkCredential]::new('', $testCredential).Password
$env:COACH_DAY7_MODE = 'review'
npm run coach:local
```

1. Open `http://localhost:3002`, sign in with those synthetic credentials and resume the review draft. The seed has checked +1/+3 and a real Day +7 obligation due today. It has no official Day +7 attempt yet.
2. Enter `My analysis of the weekly results helps our team plan.` and choose **Forgot**. Expect copy rejection, a saved Forgot recall and one next-day remedial, no answer reveal. Try uppercase/outer whitespace/trailing `!!`; expect normalized rejection. Try `Our analysis compares the survey results with last year's data.`; expect source-example rejection. Reload and confirm the candidate and saved recall remain.
3. Enter `My analysis of the monthly results helps our team plan.`. Expect the neutral near-match warning. Choose **Continue with this independent sentence**. Reveal and acknowledge the answer. Request the separate test evaluation; expect score 2. Alternatively, use `My analysis identifies three useful patterns.` for an independent exact supported fixture without a near warning.
4. Reload and sign out/in. My Words → analysis → **Review schedule & immutable first attempts** should show the same production, recall/check and accepted assessment. Repeating a request or using a second tab must retain one accepted first score. Finish the review session independently of whether evaluation succeeded.
5. Restart the helper with `COACH_DAY7_MODE='completed'` and fresh synthetic credentials to begin with an already completed independent Day +7 review and pending evaluation. Use My Words to request its first assessment; original completion and dates remain fixed.
6. Restart with `COACH_DAY7_MODE='historical'` and fresh credentials. This seeds a copied completed record before Slice 03 is applied to the disposable database. My Words shows the original `My analysis explains the weekly results.`. An explicit evaluation adds an exact-copy historical annotation and its supported mock assessment, preserving history.
7. In a fresh `review` stack, use the failure fixtures below instead of the copied candidate. Complete reveal/check first, then request evaluation. Review completion must survive the unavailable result. An arbitrary unsupported independent sentence exercises missing-fixture handling, with no invented score.

| Target | Exact Day +7 production | Expected mock behavior |
| --- | --- | --- |
| analysis | `My analysis identifies three useful patterns.` | Score 2, zero hints. |
| analysis | `My analysis of the monthly results helps our team plan.` | Near-confirmation gate, then score 2. |
| analysis | `My analysis explains the weekly results.` | Supported historical linguistic assessment; copy annotation remains separate. |
| analysis | `Our team discussed the report yesterday.` | Score 0, target absent. |
| derive | `We derive our estimate of last month's measurements.` | Score 1 (requires a separately saved eligible derive word). |
| analysis | `This independent analysis tests timeout.` | Classified timeout, unscored. |
| analysis | `This independent analysis tests provider_unavailable.` | Classified unavailable, unscored. |
| analysis | `This independent analysis tests rate_limited.` | Classified rate limit, unscored. |
| analysis | `This independent analysis tests refusal.` | Classified refusal, unscored. |

Only exact supported target/sentence fixtures receive synthetic results. Normalization for independence is not normalization for fake-provider fixture matching. The helper's preseeded target is analysis; automated tests additionally seed derive and exercise score 1. Do not edit immutable saved sentences to switch fixtures.

Stop each helper with **Ctrl+C**; retain its printed project ID if external interruption prevents cleanup. Never use `supabase stop --all`, reset the application database, or enable policy on the original project. Remove temporary variables afterward:

```powershell
Remove-Item Env:\COACH_TEST_EMAIL, Env:\COACH_TEST_PASSWORD, Env:\COACH_DAY7_MODE
Remove-Variable testCredential
```

## Changed files relative to accepted Milestone 4 working tree

New:

- `docs/Vertical_Slice_03_Milestone_05_Implementation_Report.md`
- `src/features/coach/day7-panel.tsx`
- `tests/day7.test.mjs`
- `tests/helpers/day7-fixtures.mjs`
- `tests/runtime/day7.test.mjs`

Modified:

- `scripts/coach-local.mjs`
- `src/features/coach/actions.ts`
- `src/features/coach/contracts.ts`
- `src/features/coach/mock-fixtures.ts`
- `src/features/coach/repository.ts`
- `src/features/coach/service.ts`
- `src/app/review-actions.ts`
- `src/app/words/page.tsx`
- `src/components/review-panel.tsx`
- `src/components/word-reviews.tsx`
- `src/lib/reviews.ts`
- `tests/concurrency/postgres.test.mjs`
- `tests/helpers/disposable-coach-stack.mjs`
- `tests/runtime/dashboard.test.mjs`

The preflight snapshot includes 115 existing tracked/untracked source files, preserving prior uncommitted M1–M4 work. This list describes only M5 deltas, not the cumulative `git status` since HEAD. Generated Next output and test logs are excluded. SHA-256 comparison found exactly 14 modified and five new files, with no removals. All 20 protected files checked (the engine, all migrations, package/lock/configuration/CSS, Session Editor and comparison implementation) remained unchanged. A read-only query of the original local application's migration registry still returned only `20261114000100` and `20261114000200`.

## Limits and next approval gate

Mock results verify software behavior, not educational model quality. No live provider/model, paid evaluation, real-provider reliability or production budget approval is implied. The original application and Hosted databases still require separately authorized migration rollout before this RPC-dependent integration can run there; do not apply it as part of manual fixture setup.

No known M5 functional blocker remains within the verified mock-only scope. The transient Day 0 UI-wait/CLI-process failures and recurring generated-state-dependent CSS-worker failure above remain operational uncertainties, not proven linguistic or Coach Engine defects. Passing reruns do not establish their internal root causes. Product-owner manual acceptance is still required before proceeding.

Full Learning Wizard, Day 0 quick recall UI, delayed-session-practice UI, optional paragraph UX and full learning-session completion remain Milestone 6. No metric dashboard or retrospective scoring was added. Copy normalization cannot detect all paraphrases or prove independent authorship; the near warning intentionally permits legitimate alternatives. No scores are fabricated for unknown sentences or historical unscored evidence.

No hosted deployment/mutation, existing application database reset, live/paid provider call, dependency installation/upgrade, migration edit, Git commit or push occurred. Stop here for manual review before Milestone 6.
