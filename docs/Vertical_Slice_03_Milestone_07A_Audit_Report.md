# Vertical Slice 03 — Milestone 7A software audit and quality readiness

Date: 21 November 2026 (Africa/Cairo). Scope: independent software audit, disposable local verification and future AI-quality/release preparation only. D01–D09 remain authoritative. **Full Slice 03 production readiness is not established by mock tests.**

**Final software gate: PASS within the verified deterministic mock/local scope. Full Slice 03 production release: BLOCKED by the separate gates below.** No owner/human/model approval is inferred from automation.

| Release gate | Status | Meaning |
| --- | --- | --- |
| Local mock software, security/integrity/concurrency and build | PASS | Executed results and limits below. |
| Reviewer-friendly dataset preparation | PASS | 40 source-aligned synthetic cases, blank human fields and explicit review process. |
| Human-adjudicated golden labels | BLOCKED | Zero approved labels; competent reviewers/adjudication still required. |
| Live-provider configuration/implementation approval | BLOCKED | Exact model, SDK/privacy/runtime/budget/accounting decisions unapproved; no live adapter. |
| Real-model educational evaluation | NOT RUN | No actual agreement, semantic leakage or meaning-preservation result. |
| Owner visual/product confirmation of this package | NOT RUN | Checklist is blank; earlier milestone acceptance is not new sign-off. |
| Hosted verification/migration/deployment | NOT RUN | No hosted access; separate authorization required. |
| Git commit/push | NOT RUN | Not authorized or performed. |
| Full Slice 03 production readiness | BLOCKED | Mock software passing cannot close the human/model/release gates. |

## Evidence and artifacts

Reviewed the approved Routine v1.1 and MVP v1.0, amended Slice 03 kickoff, D01–D09/operational contracts, M2–M6 implementation and hardening reports, the focused capitalization-fix report, all four migrations and current Auth/actions/Coach/learning/review/session/test boundaries. Historical report wording is context, not executable proof or a replacement for current owner approval. The old routine's draft banner and old milestone handoffs are historical; no approved source was rewritten.

Supporting deliverables:

- [Cumulative change manifest](Vertical_Slice_03_Milestone_07A_Change_Manifest.md).
- [Golden-label review package and procedure](../evals/review/README.md), including a blank first-pass worksheet and 40-case structured proposals.
- [Real-model quality and approval gates](Vertical_Slice_03_Real_Model_Quality_Gates.md).
- [Migration dependency map, snapshot and staged release plan](Vertical_Slice_03_Release_Plan.md).
- [Practical owner manual acceptance checklist](Vertical_Slice_03_Milestone_07A_Owner_Checklist.md).

## End-to-end acceptance matrix

Statuses here describe the executed software scope, not human educational adjudication. The full authenticated runtime rerun passed all 46 tests; separate Playwright and focused repeats are recorded independently below.

| Journey/gate | Source and executable evidence | Status |
| --- | --- | --- |
| Sign in, owner scope, draft resume, sign out/in | `lib/supabase/server.ts` uses request-time Auth `getUser`; real browser/Auth tests and forged HTTP attempts in `tests/runtime/coach.test.mjs`, `learning.test.mjs` | PASS |
| Due/overdue reviews before new acquisition | Review actions/panel and `save_learning_word` SQL; runtime dashboard/wizard plus DB review-first tests | PASS |
| Actual 1/2/3, plan remains two, count limits | Editor selector; DB selected-count/word locks; `tests/learning.test.mjs`, native last-slot race and runtime one/three-word cases | DB/native PASS; runtime PASS |
| Manual acquisition, hidden notes, original preservation | Editor notes→sentence step; canonical `words.first_sentence`; actual save/reload assertions | PASS |
| Day 0 explicit evaluation, 0/1/2, reason/≤2 hints | Coach actions/service/engine and exact finite fixtures; engine/service tests | PASS software contracts; real linguistic quality NOT RUN |
| Score-2 acknowledgment and other persisted choices | `coach_choose`, `guard_workflow`; service/SQL/native tests and real UI | DB/native PASS; runtime PASS |
| Prepare versus explicit correction reveal | Security migration RLS, safe RPC, DTO mask; direct table/view/RPC regression | PASS SQL/software; runtime PASS |
| Optional paragraph entered/skipped and recovery | Bounded `draft.learning`, shared versioned sync; no completion dependency | DB PASS; runtime PASS |
| Quick recall first choice→reveal→ack, Remembered/Forgot | `day0_practice`, write-once/timestamp guard; no milestone/remedial writes | DB/native PASS; runtime PASS |
| Finish authoritative evidence, accurate read-only history | SQL completion predicate, closed-row triggers, actual summary projection | DB/native PASS; runtime PASS |
| Normal/exceptional/review-only/all MVD paths | Separate learning sessions, current-day consent, retained old predicate; dashboard/wizard suites | PASS |
| Cross-midnight recovery and delayed practice | Actual current-date acquisition, immutable expected/actual dates, `delayed_session_practice` and paused recovery | DB PASS; runtime PASS |
| Day +7 independent production, copied/near/partial recovery | Trusted structured submission, SQL before-insert guard and versioned annotations; native/DB/Day +7 runtime | DB/native PASS; runtime PASS |
| Day +7 review independent from Stage 1 evaluation | Unchanged `review_attempt_is_complete`, purpose guards and historical snapshots | DB PASS; runtime PASS |
| Separate Playwright acceptance | New isolated runner binds existing spec to generated Auth/API/config, never the default hosted/dedicated-account environment | PASS: 2 tests, 0 failed/skipped after test corrections |
| Owner visual/product acceptance of this package | Blank checklist; automation does not imply human sign-off | NOT RUN |

## Security, integrity and concurrency findings

### Verified implementation boundaries

1. **Ownership/authentication:** every protected Coach, learning, session and review Server Action authenticates with `requireLearner()` before data access. Sign-in/out are Auth operations, not a source of browser-supplied ownership. Authenticated reads/writes are owner-filtered and RLS-protected; trusted Coach owner IDs derive from Auth, never request JSON.
2. **Privileged writes:** server-only `coach/repository.ts` rechecks owned canonical source and protected fixture marker before every trusted operation. Only restricted RPCs open/claim/commit/annotate. `service_role` direct DML on the four new tables is revoked too; its broader global Supabase capability is not claimed to be least-privilege. No credential/lease enters learner DTOs. Actual role tests use local PostgreSQL, not only an in-memory substitute.
3. **Safe correction reads:** `20261120000200_vertical_slice_03_day0_security.sql` is mandatory. `call_owner` hides all correction-row fields before persisted reveal, including direct column SELECT and invoker `coach_results`; `coach_day0_state` returns null correction. Application DTO masking supplements SQL. The security-upgrade test first reproduces the pre-fix exposure, then checks unchanged evidence after the additive fix.
4. **Canonical evidence:** original sentences remain only in `words`/`review_productions`. Accepted calls are terminal; accepted workflow pointers, learner choice and reveal groups are write-once. Unique partial indexes allow one running and one accepted call per workflow/stage. Deferred owner/workflow FKs and accepted-link trigger require atomic official acceptance. Later correction or mock configuration never rewrites the first grade.
5. **Ordering and recovery:** first save precedes claims; persisted choice precedes correction. SQL controls transition legality and actual learner-action timestamp/date/timezone. Provider I/O occurs outside DB transactions; a successful engine response is unofficial until trusted commit/read-back. Failed/lost commits, active/expired claims and stale responses have explicit tests; external exactly-once charging is not promised.
6. **Concurrency:** owner advisory lock plus physical owner-wide workflow writes fence stale higher-isolation budget snapshots. No-op writes preserve logical revisions, so claiming A does not logically modify B. Native READ COMMITTED, REPEATABLE READ and SERIALIZABLE tests retain `40001`/retry behavior, uniqueness, shared budgets and stale-token fencing. Session parent locks/versions protect acquisition, recall, closure and completion.
7. **Day +7 integrity:** exact/normalized copies of Day 0/source examples are checked on all production insertion paths, including direct privileged insert trigger. Structured RPCs persist valid recall and Forgot remedial independently of rejected candidate text. Near confirmation cannot bypass exact checks. Historical annotations append without rewriting production/completion; extra practice is not eligible merely because it has a production row. Day +7 Stage 2 is rejected at request, service/repository and SQL boundaries.
8. **Completion/history:** regular completion checks count, required original-session-date reviews and every started review, each accepted/gated/revealed Coach result and checked quick recall. Paragraph is optional. Legacy practice predicate is retained as `slice02_session_has_completion_evidence`. Closed incomplete history cannot become completed. A later Finish records actual completion metadata, not an activity award.
9. **Offline isolation:** application rejects production mode, default/hosted endpoints, missing server-only credential, absent enable flag and mismatching protected fixture identity. Actions instantiate only the deterministic fake. Migration policy is `{}`. Default engine stub is unavailable. A real provider key cannot change any of these branches. Unknown exact inputs remain unscored.
10. **Rendering/prompts:** model/learner text is rendered as plain React text, not trusted HTML. Fixed instructions and serialized untrusted input are separate; AST tests enforce the engine's pure boundary. Pattern checks detect obvious leaks only and cannot prove semantic safety or actual model injection resistance.

### Important limits and compatibility assumptions

- Quick-recall/review **flow projections** hide unrevealed meanings/examples. `learning/repository.ts` fetches meaning only for persisted revealed recalls. The learner still owns and can read their saved notebook through `words`/My Words; this is not cryptographic secrecy from the author. Do not describe SQL note access as prohibited or equate it with the separately protected generated correction.
- Strict current-day acquisition is the new `save_learning_word` contract. The accepted legacy/manual-date `save_session_word` interface remains for Slice 01/02 compatibility and fixture seeding, with review-only/current-consent/review guards. This audit does not claim a global ban on owner-supplied manual dates through every legacy API. Existing evidence dates are not rewritten.
- Current reviews gate further acquisition during later-day recovery. Completion retains approved original-session-date obligations plus started reviews; newly due but unstarted later obligations remain due and are never marked complete by finishing an older batch. MVD/review retain same-date qualification.
- Timer active intervals are owner/client-reported, shape/order-validated and tested for pause/hidden/offline/interruption behavior. They do not prove human attention or prevent a malicious owner fabricating self-reported intervals. No new retrospective activity/metrics system exists.
- Copy normalization/near similarity cannot prove semantic independence, detect all paraphrases/zero-width tricks or adjudicate legitimate alternatives. Deterministic leak checks can miss disguised repairs or reject legitimate text. Those remain human/model-quality gates, not passed linguistic guarantees.
- The non-production fixture marker/policy protects normal application roles; a database administrator or operator holding all trusted credentials can deliberately reconfigure a local database. Admin-proof storage is not promised. Account deletion/cascading synthetic cleanup is intentional, not an application evidence-edit capability.
- Day +7 safe view intentionally omits engine_version; the DTO reports null rather than guessing, while the immutable call retains its actual version. No read grant was broadened for cosmetic symmetry.

No new proven application/security defect requiring a migration, dependency change or product amendment has been found. Existing boundaries were not refactored. The separate Playwright runner is audit tooling, not a new application capability. The existing dedicated-account spec received only small test corrections described below; its assertions/timeouts were not deleted or increased.

## Actual verification and transient failures

| Check | Status | Current audit evidence |
| --- | --- | --- |
| `npm test` | PASS | 131 passed, 0 failed/skipped. |
| `npm run test:concurrency` | PASS | Fresh retry: 43 passed, 0 failed/skipped; native disposable PG cluster, including parent. Initial tool-interrupted attempt has no final result and is not counted. |
| `npm run test:database:local` | PASS | 1 passed, 0 failed/skipped; actual local Supabase roles and zero strict `plpgsql_check` errors/warnings in a separately created/dropped DB. |
| Full authenticated runtime | PASS | 46 passed, 0 failed/skipped: 14 Day 0, 10 dashboard/review/MVD, 12 Day +7, 10 wizard, counting parent tests; generated current-schema stacks only. |
| Fresh focused runtime repeats | PASS | Day 0 + wizard repeated sequentially on fresh stacks: 25 passed, 0 failed/skipped (15 Day 0 including new account-switch case, 10 wizard, including parents). |
| `npm run eval:offline` | PASS software only | 40/40, 0 human-reviewed, educational quality `not_run`. |
| Focused eval/CLI repeats | PASS | `tests/engine-evals.test.mjs` twice: 4 passed each; real flag rejected with exit 2, deterministic report unchanged. |
| Lint/typecheck | PASS | Both exit 0; no dependency or configuration change. |
| Production build/CSS | PASS | Default Next.js 16.4.6 Turbopack build exit 0: compilation 2.4 s, TypeScript 6.6 s, 8/8 static pages in 3.6 s and final optimization. Current HTML-referenced CSS contains all five layout utilities/tokens, processed directives and correct body mappings. |
| Separate Playwright | PASS | Corrected run and an unchanged fresh-stack repeat: 2 passed, 0 failed/skipped each. Generated local Auth/API/schema/credentials; default config never used. |
| Diff/integrity/package validation | PASS | `git diff --check` exit 0; new/modified whitespace checked too. 40 source-aligned cases, all human fields unreviewed/null; local links resolve. Preflight comparison described below. |
| Live configuration approval | BLOCKED | No model/SDK/privacy/pricing/runtime/budget approval or live adapter. |
| Real-model educational quality | NOT RUN | No live run or approved human labels; no educational results fabricated. |
| Hosted migration/deployment/Git | NOT RUN | Not authorized. |

Initial local tools stopped returning after the unit/local-role successes. The native log contained only startup warnings, the requested runtime log did not exist, and the attempted checkpoint file was absent after recovery. No pass/fail counts are fabricated for those interrupted commands. The owner stopped the manual disposable helper with Ctrl+C; the audit did not terminate it. After tool recovery no audit Node process remained. Docker's Linux-engine pipe was temporarily absent; installed Desktop status reported unavailable, startup reported already running, then container inventory was available. This sequence does not establish the prior stall's root cause or a Next.js defect. The fresh native retry passed; all initial evidence is retained under `.next-runtime-test/m7a-*`.

Earlier M4–M6 intermittent evidence was inspected in source/reports: panel-button waits, CLI child-process `0xC0000409`, short-lease load assumptions, teardown ordering, stale UI callback races, accessible names and old completion copy. Existing fixes wait on persisted/semantic states; no timeout is raised or assertion removed in this audit. The focused CLI suites passed twice unchanged; fresh Day 0/wizard repeats passed all 25 tests. The old CLI/panel/lease failures did not recur. Passing reruns cannot identify an unobserved Windows/process cause or prove a race impossible.

Separate Playwright attempts exposed audit/test issues, retained as failures rather than hidden passes:

- First attempt exited 1 **before any test started** because the generated config directory became Next's working directory. The new runner now sets the repository working directory explicitly.
- Second attempt: **1 passed, 1 failed**. A label locator matched both the active consent checkbox and a retained hidden-page checkbox. The accessible snapshot had one active checkbox. The spec now uses the accessible checkbox role, which excludes hidden pages, rather than an arbitrary `.first()` or removed assertion.
- The same run printed a hydration attribute warning showing `caret-color: transparent` on login inputs during screenshot testing. Screenshots now preserve the initial caret instead of injecting caret-hiding mutations. The following run no longer printed that warning. This is evidence of a test-induced DOM mutation in this scenario, not proof of a general React/Next defect or its universal absence.
- Third attempt: **1 passed, 1 failed**. The test clicked the My Words link and immediately reloaded while the active page was still Session. Its failure snapshot preserved the saved original and pending Coach state. The spec now asserts the destination URL **before** reloading, preserving the original persistence assertion. Final results are recorded separately below.
- Fourth attempt: **1 passed, 1 failed**. It inspected already-visible older history and reloaded before the second close action completed, aborting a pending request (`ECONNRESET` in server output). The source/recovery snapshot retained the first sentence, one saved word and a live draft, rather than falsely completing it. The test now waits for the actual no-active-draft lifecycle outcome and scopes history assertions to the newly saved word's session. Fifth attempt: **2 passed, 0 failed/skipped**. No application code or timeout change was needed.

The focused repeat adds and passes a genuine coverage check for switching to a different account in the **same** browser context and back/forward navigation. It asserts that the other owner's visible Coach/word evidence is absent, verifies cross-owner RPC denial and confirms no implicit evaluation call. This supplements the earlier separate-context/HTTP ownership tests; it does not claim browser memory/local draft storage is securely erased or that a local administrator cannot inspect it. The full run's 46 tests preceded this added test; the 25-test focused repeat includes it. Counts are separate executions, not a claim that a single 47-test full command ran.

The historical CSS-worker failure did **not recur** in this audit's production build. No artifact quarantine, backup removal or configuration workaround was needed. Its prior internal root cause remains unproven. If it recurs later, retain the initial error and use only the approved ownership-checked generated-artifact quarantine/retry procedure. No new computed-style certification is claimed: this audit checks the CSS actually referenced by current production HTML, and separate browser acceptance covers development-rendered login/mobile behavior. Comprehensive production-host visual/browser certification remains separate.

All final post-recovery unit/native/local-role/full-runtime/focused-runtime/offline/static/build checks passed without application changes. The separate spec's initial failures above remain recorded. Node experimental strip-types/module-format and Playwright color-environment warnings are informational; no dependency/configuration change was made to suppress them. No new qualifying Next.js framework feedback issue remained after distinguishing test-induced DOM/navigation behavior from product/framework defects; no external bug report was submitted.

## Golden dataset and real-model readiness

The review package preserves all 40 original candidate IDs/inputs, the source dataset version/SHA, synthetic origin and provisional status. It separates 28 ordinary Stage 1 cases, eight Stage 2 cases and four injected output faults. Every human identity/date/score/adjudication field is null or `not_reviewed`. Proposed scores/rationales are implementation-authored hypotheses; Stage 2 original scores come from supplied synthetic Stage 1 context, not new human labels. **Approved golden labels: 0.**

Coverage includes correct/incorrect/missing targets, meaning/POS/collocation, ambiguous 1↔2, legitimate alternative meaning, unrelated grammar, hint leakage, injection, Day +7, partial/successful second attempts, inability and score-2 acknowledgment. Reviewers must independently label before consulting proposals, record disagreements and adjudicate a separately versioned golden artifact. Four contract faults do not become linguistic accuracy cases. No meaningful real-model agreement, severe-reversal rate, leak rate or meaning-preservation score exists yet.

The separate quality-gate document specifies required snapshot/SDK/schema/privacy checks, approved retries/timeouts/budgets/accounting, human process and explicit rejection criteria. The kickoff's approximate ≥80% agreement and zero critical reversals/full-sentence leaks are provisional calibration targets requiring owner acceptance, not achieved evidence or universal release thresholds.

## Scope, remaining gates and next action

Final SHA-256 comparison against the 132-file preflight snapshot found **nine new files, two modified test files and no removals**. All preexisting application/engine/fixture catalog, all four migrations, dependency/package/configuration/CSS files and approved historical documents are unchanged. The cumulative HEAD comparison is **18 modified tracked files + 69 untracked files = 87 paths**; most are previously accepted M1–M6 work, not new 7A changes. The manifest records current hashes and distinguishes the 7A delta.

Exact 7A additions:

- `docs/Vertical_Slice_03_Milestone_07A_Audit_Report.md`
- `docs/Vertical_Slice_03_Milestone_07A_Change_Manifest.md`
- `docs/Vertical_Slice_03_Milestone_07A_Owner_Checklist.md`
- `docs/Vertical_Slice_03_Real_Model_Quality_Gates.md`
- `docs/Vertical_Slice_03_Release_Plan.md`
- `evals/review/README.md`
- `evals/review/REVIEW_WORKSHEET.md`
- `evals/review/candidates.v1.json`
- `scripts/audit-e2e-local.mjs`

Modified only in tests: `tests/e2e/slice.spec.ts` (reproduced locator/navigation/closure/screenshot corrections) and `tests/runtime/coach.test.mjs` (same-browser account-switch coverage). No package command/dependency or application implementation was added. The standalone audit runner is invoked with `node --experimental-strip-types scripts/audit-e2e-local.mjs`; it generates private process-only credentials/configuration and fails instead of reusing an occupied test server.

After all browser runs, Docker inventory contained only the six original application containers, with no generated Coach project. A read-only metadata query of the original local application still returned only migrations `20261114000100` and `20261114000200`, no `coach_calls` table, and zero leftover `vocabulary_slice03_*` test databases. No real learner row was read or edited to obtain this proof; preservation testing uses synthetic upgrade snapshots rather than a fabricated Hosted snapshot.

No unresolved software blocker was found within the tested mock-only scope. Recommended next action: owner reviews this audit/manual checklist, appoints competent reviewer(s) and adjudicates the provisional dataset; separately approve any later live-provider implementation, exact configuration and paid evaluation allowance. The current provenance schema and service intentionally support mock mode only, so adding a key or replacing a stub alone is not an approved live integration. Hosted migration/deployment and Git actions require later explicit approval. Metrics/exports/Parking Lot, real hosting behavior and broad cross-browser/assistive-technology certification are not claimed by this slice.

No live or paid provider call, provider/dependency installation, Hosted Supabase access/change, existing application database reset/migration, commit or push occurred. Stop after 7A; no live-provider or production rollout work is started.
