# Vertical Slice 03 — Milestone 2 implementation report

Date: 20 November 2026. Scope: secure persistence and database tests only.

Manual-review follow-up: [Milestone 2 hardening report](Vertical_Slice_03_Milestone_02_Hardening_Report.md) records the subsequently confirmed/fixed draft-preservation and unrelated-revision defects, precise amendments to the unapplied Slice 03 migration, and the successful authenticated runtime rerun. Milestone 2 remains pending final manual acceptance. The verification results below describe the initial delivery before that focused pass.

## Delivered migration and evidence preservation

New migration: `supabase/migrations/20261120000100_vertical_slice_03_persistence.sql`.

Exactly four tables were added: `coach_workflows`, `coach_calls`, `day0_recalls`, `production_checks`. Canonical sentences remain in `words.first_sentence` and `review_productions.first_sentence`; neither is duplicated in coach storage. The two deployed migrations are unchanged.

The migration adds functions, triggers, owner policies, a safe result view, an ownership-composite production key and nullable session completion date/timezone columns. Historical columns are not updated, scores/recalls are not backfilled, and no calls are initiated. Historical completion attribution remains unknown where it was not recorded; it is not reconstructed.

The prior MVD/review predicate is retained verbatim as `slice02_session_has_completion_evidence`. The new `session_has_completion_evidence` delegates practice sessions to it and implements the regular-learning branch. The existing closed-session guard remains active. Day +7 review completion continues to use the unchanged AI-independent `review_attempt_is_complete` predicate.

Upgrade tests create synthetic closed learning history, completed reviews, completed first-day MVD, a draft, original recall/remedial/reveal/acknowledgment evidence and historical copied/unscored Day +7 production before applying Slice 03. All seven original tables' historical columns are compared before/after. An explicit subsequent copy annotation is also tested to leave those snapshots unchanged. Administrative cleanup tests exercise the deferred workflow/call references without leaking dependent rows.

## Authorization and integrity

- RLS is enabled on all four tables. Learner reads are owner-scoped. Anonymous access and browser DML are revoked.
- Browser roles cannot execute `coach_open`, `coach_claim`, `coach_finish` or `annotate_production`. Only `service_role` has their execution grants. Direct DML on the new tables is revoked from that role too.
- `coach_results` uses invoker security and only safe column grants. Lease tokens, request keys and internal reservations are not readable through browser table access. `SELECT * FROM coach_calls` is intentionally not permitted.
- Learner operations derive ownership from `auth.uid()`: `coach_choose`, `coach_reveal`, `day0_practice`, structured review submission/recovery and learning acquisition/completion.
- Trusted operations require an explicit owner and verify that owner against the source, workflow and call. The later server action/service must additionally authenticate the actual learner before passing that owner; no server adapter or engine is implemented in this milestone.
- All new security-definer functions have an empty search path, schema-qualified application objects and explicit execution grants. The private schema and its functions are inaccessible to browser/service roles directly.
- Accepted calls become terminal and immutable; write-once accepted references are checked by composite deferred foreign keys and a deferred constraint trigger. That trigger uses definer rights because it may execute after the originating definer RPC has returned to the invoking role. Native PostgreSQL caught and verified this distinction.
- Choice groups are write-once and mutually exclusive. Score-2-only acknowledgment, independent second text, Stage 2 ordering, Day +7 Stage 1-only behavior and correction reveal are checked at the database boundary.
- Evaluation fields and correction fields are separate typed column groups; evaluation cannot accept a correction field. Scores, hint count/length, controlled issue tags, output bounds and basic structured types are validated. SQL cannot prove linguistic quality or detect every disguised answer in a natural-language hint; those engine/eval gates remain later work.

Application-role immutability is not a promise against a database administrator deliberately disabling protections or performing administrative cleanup. Existing disposable-Auth-user cascade behavior is preserved.

## Claims, recovery and monetary policy

Claim and commit are separate short transactions; provider I/O belongs between them in later integration. Claims use owner-scoped transaction advisory locking plus coordinator row writes, protecting shared quotas even under stale repeatable-read/serializable snapshots. Uniqueness allows one running and one accepted call per workflow/stage. A lease token and expiry fence stale result commits. Lost-response retries return accepted results instead of replacing them.

Running calls may transition once to accepted, failed, expired or stale. A finite failure class is stored without creating an evaluation. Same-key retries preserve their operation identity; a new explicit request key is used to request another attempt after terminal failure/expiry. Failed DB transactions leave no official result or half-linked accepted pointer. External exactly-once billing is not claimed.

`coach_private.policy()` returns an empty object in the migration. All calls, including mocks, are disabled in the deployed definition. Only test setup in newly generated disposable databases replaces it with finite synthetic mock settings. No environment variable, browser GUC or request parameter can enable live mode through these RPCs.

A later approved migration/administrative policy definition must supply enabled mode, actual model/provider and prompt/rubric/schema versions, timeout, lease, output-token limit, maximum daily calls, per-stage attempt limit, monetary reservation and daily spend allowance. Live mode additionally requires an approval flag and model. No live model, price, hosting limit or approval is invented here.

Billing days are UTC so timezone changes cannot reset quotas. Learner activity still uses its recorded local timezone. Every call status, including uncertain/expired/failed calls, retains its full reserved monetary amount in accounting. This is conservative upper-bound reservation, not an actual-cost calculation or refund system. Metadata records returned token usage when provided. A future live reservation must be an approved conservative request-cost bound; no live calls are possible under the default policy.

## Day +7 production and compatibility

`production_normalize_v1` matches the approved normalization algorithm. The pure application utility `src/lib/production-comparison.ts` and shared JSON vectors exercise identical behavior, including compatibility Unicode, whitespace, quotes, dashes, terminal punctuation, internal punctuation preservation and non-ASCII boundaries. The near-warning heuristic uses token Levenshtein similarity with the approved threshold and minimum token count.

Both existing production-insertion RPC paths now precheck candidates and skip rejected production without rolling back a separately saved recall or next-day remedial. A before-insert trigger also rejects copied production through privileged direct insertion. Accepted new Day +7 production gets its versioned check in the same transaction; near-match continuation must be explicit. No reference sentence is returned by the copy checker.

Compatibility is deliberate:

| Interface | Behavior / later integration requirement |
| --- | --- |
| `record_review` | Retains its UUID return type. A rejected/missing production leaves a valid partial recall. Existing reveal gates still refuse missing required production. |
| `finish_review_feedback` | Retains void return type. It cannot introduce a copied first production. Existing acknowledgment gates still require a saved production/reveal. |
| `record_review_checked` | New structured `attempt_id` and `production_status`: saved, missing, production_rejected or near_confirmation_required. New UI should use it. |
| `save_review_production` | New structured partial-production recovery with explicit near-match confirmation. |
| Historical copy checks | Explicit trusted `annotate_production`, idempotent per existing production/version, no automatic regrading or metric/completion changes. |
| Legacy status columns | `words.feedback_state` and `review_productions.evaluation_state` stay unchanged. Later UI must use coach records/results rather than these fixed placeholders. |

The checks table additionally supports a historical `invalid` classification, such as a punctuation-only old sentence that the old length constraint permitted. This is a small classification extension, not a fifth table or a change to historical eligibility. New invalid production is rejected.

## Day 0, completion and dates

Quick recall is separate from scheduled reviews: first Remembered/Forgot → reveal → answer-check acknowledgment. Every first result and subsequent action date/timezone group is protected. The database derives dates from actual saved timestamps and validated timezones. Day 0 Forgot does not schedule a remedial and does not change delayed-retention evidence.

Same-day recall is `same_day_session_practice`; later-day recall is `delayed_session_practice`. The latter can satisfy procedural recovery but never records an observed immediate Day 0 result or satisfies a scheduled milestone. Original session and learning dates remain unchanged. Completed regular sessions receive actual completion date/timezone separately from original session date.

Regular completion requires the chosen actual word count, completed required reviews and all started answer checks, every word's accepted evaluation/gate/correction/reveal and checked quick recall. A direct update that increases the selected count while completing is also rejected. Optional paragraph text remains a bounded `draft.learning.connected_paragraph`, persisted by the existing draft mechanism and read-only after closure; it is never a completion condition.

`save_learning_word` is the new acquisition RPC for later wizard integration. It validates actual current local learning date, current due reviews, explicit current-day exceptional consent, session version and ownership, and retains optional learning draft text. The legacy `save_session_word` manual-date contract remains available for accepted Slice 01/02 behavior and fixtures. Its insert triggers additionally reject review-only word entry and gate review obligations through the later of the session and submitted learning date. Cross-date Friday/Saturday insertion requires matching current-day consent metadata. Neither path rewrites an existing saved learning date.

Review-only sessions cannot acquire new words even if their old exceptional flag is true; D06 requires a separate learning session. No UI conversion or new wizard was implemented. Prior-day MVD/review can close later only if their original-date qualification already exists; later-day feedback cannot substitute for that requirement. Tests model both cases through synthetic historical inserts, without overriding a production clock or editing first evidence.

Existing completion calls that do not supply a timezone receive truthful UTC close-date metadata; `complete_learning_session` accepts a validated explicit timezone for the new learning path. Session closure alone and provider callbacks are not new learner-activity awards. Progress/streak reporting remains out of scope.

## Verification and environment safety

All destructive test operations are limited to newly created in-memory databases, generated ephemeral native clusters, or generated `vocabulary_slice03_<uuid>` databases inside the verified local Supabase container. Local Docker context must be a local named pipe or local Unix socket. Generated database names and current database identity are checked before applying migrations and dropping only that generated database. No reset or migration was applied to the existing local application database.

The Supabase test uses its actual cluster roles (including service_role BYPASSRLS), synthetic identity rows and a disposable schema. It tests definer calls and denial paths under real roles, then invokes Supabase's installed `plpgsql_check` on public/private functions, with trigger relation context and zero error/warning tolerance. This is direct strict schema checking, not a claim that the CLI `db lint` command succeeded.

Windows Docker TCP forwarding refused connections at the published local database/API ports after Docker Desktop started. Container-local PostgreSQL remained healthy, so SQL role/lint checks use container stdin through the verified local Docker pipe. This does not bypass a denied operation or contact a remote service; the escalated local test permission was granted.

Initial delivery results, before the focused hardening pass (Node counts include parent tests):

| Check | Actual result |
| --- | --- |
| `npm test` | 67 passed; 0 failed, skipped or cancelled |
| `npm run test:concurrency` | 35 passed; 0 failed, skipped or cancelled |
| `npm run test:database:local` | 1 passed; actual Supabase roles and zero strict schema errors/warnings |
| `npm run lint` | Passed; zero warnings |
| `npm run typecheck` | Passed |
| `npm run test:runtime` | Failed before browser/server startup: local Auth learner creation returned fetch failed/status 0 |
| `git diff --check` | Passed; new-file whitespace also inspected |

Earlier verification found and fixed loop/type lint warnings, the deferred-trigger rights issue, and a test-helper name collision. Those failures are not hidden as successful runs. The first native initialization needed sandbox escalation; final native runs completed with the required permission. Node's existing experimental type-stripping/module-format notices remain informational.

- `npm test`: full unit/PGlite/database regression, including upgrade preservation.
- `npm run test:concurrency`: original races plus real-role coach contracts, two trusted claims/commits, competing learner choices, expiry/stale results, final recall acknowledgment versus completion, and higher-isolation shared quotas. Ephemeral cluster stopped/removed afterward.
- `npm run test:database:local`: actual Supabase role checks plus strict schema checking; generated database removed afterward.
- `npm run lint` and `npm run typecheck`: relevant static checks.
- `npm run test:runtime`: attempted; failed before sign-in/Next server startup while creating the disposable local Auth learner (`fetch failed`, status 0). No authenticated browser regression pass is claimed.
- `git diff --check`: whitespace validation, supplemented for new untracked source files.

Local `db reset --no-seed` was intentionally not run against the user's existing database. CLI `db lint` over Windows TCP was not used; its schema-checking engine was run inside the isolated Supabase database instead. Production build and hosted/dedicated-learner E2E were not run for this database-only milestone. Real-model evaluation: NOT RUN.

## Changed files and review boundary

Created:

- `supabase/migrations/20261120000100_vertical_slice_03_persistence.sql`
- `src/lib/production-comparison.ts` (pure comparison only; no engine/provider)
- `tests/coach.test.mjs`
- `tests/helpers/coach.mjs`
- `tests/fixtures/production-comparison.json`
- `tests/fixtures/coach-local.sql`
- `tests/local/coach.test.mjs`
- `docs/Vertical_Slice_03_Milestone_02_Implementation_Report.md`

Updated:

- `tests/helpers/database.mjs` — trusted-role fixture support.
- `tests/concurrency/postgres.test.mjs` — coach contracts/races and proportional timeout.
- `package.json` — type stripping for shared comparison checks in concurrency tests; new local DB test command. No dependency changes.
- `docs/Vertical_Slice_03_Product_Architecture_Decisions.md` — records the subsequent Milestone 2 approval without rewriting the historical Milestone 1 review state.

The kickoff already had the owner's/Milestone 1 changes at the start of this milestone and was not edited again. Historical routine/MVP, deployed migrations and application UI/actions remain unchanged.

At initial delivery, local Windows-to-Docker Auth/API connectivity blocked authenticated browser regression. The focused hardening report above supersedes that blocker with current connectivity evidence and 10 passing runtime tests; the initial failure is retained here for traceability. There is no claim of release-ready Slice 03 UI or educational model quality. The trusted server adapter, engine, model-quality harness and new wizard wiring are later milestones and require the owner's next authorization.

No hosted database was connected or changed; no live provider installed/called; no paid call, Git commit or push occurred. Stop for manual review before Milestone 3. No new verified Next.js framework feedback candidate arose from this database-only work.
