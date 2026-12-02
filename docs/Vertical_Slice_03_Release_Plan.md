# Slice 03 — staged release and evidence-preservation plan

Compatibility candidate addendum: [current migration, read-only verification and separate cutover/bootstrap gates](Slice_03_Hosted_Compatibility.md). Historical results and target assumptions below remain dated evidence, not a statement of current Hosted state.

Prepared 21 November 2026 (Africa/Cairo). **Plan only. No hosted read, migration, deployment, policy enablement, Git commit or push is authorized or performed by this document.** Mock software acceptance, owner visual acceptance, real-model quality, paid evaluation, hosted release and Git approval are separate gates.

## Migration dependency map

```text
20261114000100_vertical_slice_01.sql  [already deployed; immutable]
  study_sessions, words, one_active_draft_per_learner,
  version/closed/original-text guards, word and session lifecycle RPCs
    ↓
20261114000200_vertical_slice_02.sql  [already deployed; immutable]
  owner composite keys; review_obligations/attempts/productions/reveals/feedback;
  deterministic +1/+3/+7/+14/+30 schedule; review/MVD evidence predicate
    ↓
20261120000100_vertical_slice_03_persistence.sql  [unapplied to app/Hosted baseline]
  coach_workflows, coach_calls, day0_recalls, production_checks;
  claim/commit/choice/reveal; copy checks; learning acquisition/completion;
  renames the old predicate to slice02_session_has_completion_evidence;
  nullable future completion attribution; policy remains {}
    ↓
20261120000200_vertical_slice_03_day0_security.sql  [same rollout required]
  explicit-reveal RLS on correction reads; safe coach_day0_state projection;
  nullable engine_version; pinned claim configuration; policy still {}
```

Apply the four exact reviewed files in order in disposable upgrade tests. The second Slice 03 migration is required for correction confidentiality; persistence alone is not a releasable security baseline. Do not rewrite migration history, replay the deployed first two files, or enable calls between the Slice 03 migrations. No automatic historical evaluation, annotation, recall or score backfill occurs in Slice 03.

The cumulative source manifest is [Milestone 7A change manifest](Vertical_Slice_03_Milestone_07A_Change_Manifest.md). It compares the working tree with HEAD and includes accepted uncommitted M1–M6 work, the focused capitalization correction and 7A artifacts. Ignored builds, logs, temporary stacks and environment files are not source changes.

## R0 — Before any hosted action: BLOCKED pending separate approval

The operator must identify the intended project without printing credentials, obtain owner approval for the exact source/migration hashes and deployment target, and verify current remote migration history **read-only**. Do not infer the current hosted state from old reports. Inspect the installed CLI's current help before using remote/dry-run flags; no remote command is executed in this audit.

App source now requires Slice 03 RPCs; do not point the new wizard at an unupgraded application database. SQL defaults and the application both disable production mock calls. A normal production regular-learning journey cannot finish mandatory feedback with this mock-only adapter: full learner production release stays blocked until the separately approved live integration and quality gates exist. A restricted software-only staging preview must be clearly described as unavailable/pending rather than a healthy live learning service.

## R1 — Read-only evidence snapshot plan

Use a short, consistent read-only transaction under a dedicated read-only role with approved SELECT/catalog access. Do not invoke app mutation RPCs, private policy functions, backfill, annotation or grading to "verify" deployment. Export sensitive evidence only to approved encrypted storage outside Git/general logs; restrict access and record hash, timestamp, schema/migration version and retention. Do not paste learner text into reports.

Capture original rows/column lists and deterministic hashes keyed by stable IDs for all seven legacy tables: `words`, `study_sessions`, `review_obligations`, `review_attempts`, `review_productions`, `review_reveals`, `review_feedback`. Include original sentences and all source notes, scheduled/actual dates, recall results, production text, revealed/acknowledged timestamps, closed states, active intervals, drafts and versions. Record counts and linkage, including the protected historical learner evidence, without reproducing that private text in a new committed fixture.

Before/after comparison must use the **same original columns**, not fail merely because additive columns exist. For example, after Slice 03 compare session JSON with `completion_date` and `completion_timezone` excluded against the pre-upgrade original-session JSON. Existing historical attribution remains null; do not reconstruct it. Where Coach rows already exist in a staging baseline, exclude only the newly added `engine_version` from that upgrade comparison and verify old rows retain null rather than a guessed version.

Example read-only integrity checks (operator adapts approved owner filters; none run against Hosted here):

```sql
begin transaction isolation level repeatable read read only;
set local time zone 'UTC';
select version from supabase_migrations.schema_migrations order by version;
select user_id,count(*) from public.study_sessions
  where status='draft' group by user_id having count(*)>1;
select word_id,checkpoint,count(*) from public.review_obligations
  where kind='milestone' group by word_id,checkpoint having count(*)<>1;
select word_id,scheduled_date,count(*) from public.review_attempts
  where scheduled_date is not null group by word_id,scheduled_date having count(*)>1;
select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname in
    ('coach_workflows','coach_calls','day0_recalls','production_checks');
select schemaname,tablename,policyname,roles,cmd,qual from pg_policies
  where schemaname='public' order by tablename,policyname;
commit;
```

Use the same UTC timestamp rendering, original column set, row ordering and text encoding for before/after exports and hashes. Otherwise a display/session setting can create a false difference in unchanged evidence.

Also check each owned word has exactly the checkpoint set {1,3,7,14,30} at `learn_date + checkpoint`, owner-composite FKs are validated, first official attempt uniqueness holds and preexisting schedules remain byte-for-byte unchanged. The duplicate query alone does not prove missing milestones; compare every word's full expected set. A read-only role may need a separately approved metadata SELECT grant; do not obtain service credentials just to bypass missing read access.

Use catalog ACLs/`has_function_privilege` to confirm anon/authenticated cannot execute `coach_open`, `coach_claim`, `coach_finish`, `annotate_production`; inspect safe call column grants separately from whole-table SELECT. `SELECT * FROM coach_calls` being denied is intended. Verify all new definer routines have empty search paths and explicit grants. Verify the invoker view and explicit-reveal RLS are installed. Private policy remains disabled; compare its catalog definition/hash with the approved disabled migration through authorized metadata access rather than invoking private app functions from a read-only role.

## R2 — Local upgrade preservation: software gate

Require fresh native/PostgreSQL-role and disposable Auth/API tests with the exact reviewed migration order. Pre-Slice-03 synthetic fixtures must include completed and closed-incomplete sessions, a recoverable draft, original sentences, official recall/reveal/check, remedials, extra practice and copied/unscored historical Day +7 productions. Compare legacy evidence before/after each additive upgrade; explicitly annotate/evaluate only on request and prove no rewrite or date movement. Test the security migration against accepted but unrevealed correction evidence as well as clean installs. Do not use the existing local application database as this upgrade fixture.

## R3 — Staging rollout: NOT RUN

After approval, rehearse the exact release in an isolated hosted staging project with synthetic users/data and disabled calls. Review a migration dry-run before actual application, including grants, DDL locks and SQL-function replacement dependencies. Preserve a tested backup/restore route and maintenance window. No drop, reset, truncation or broad data rewrite is part of this release.

Install both additive migrations before exposing the new application. Keep mock/live calls disabled, verify post-migration evidence and Auth/RLS with staging users, then deploy the exact tested bundle. Older UI may expose now-invalid review-to-learning affordances during a mixed-version window; coordinate the release rather than relying on the database error as normal UX. Verify the public environment points to the intended staging project; keep service credentials server-only and absent from browser bundles. Test rollback to a maintenance/read-only experience before inviting a learner.

## R4 — Production rollout: BLOCKED

Requires owner visual/product acceptance, real-provider implementation approval, model-quality approval and explicit hosted deployment authorization. Recheck remote drift read-only, make the consistent evidence snapshot, review dry-run, apply only the pending additive migrations in order, verify evidence/security, deploy the approved source and perform scoped post-deploy checks. Live policy enablement is a **separate**, reviewed fail-closed configuration change; no default model/budget can be inferred from mock settings. Git commit/push also requires the user's explicit later authorization.

Post-deploy checks must cover genuine Auth sign-in/out/refresh, anonymous redirects, cross-owner denial using dedicated synthetic staging accounts, no browser privileged key, correction reads hidden before reveal, unsupported output rejection, one accepted result, stale claims, current-date review gating, Day +7 completion during AI outage, regular pending-state integrity, quick-recall order, original schedules and closed histories. Read-only snapshot comparisons protect actual learner history; do not run destructive acceptance scripts or use a hosted real learner account as a test fixture. No provider calls without their own allowance/approval.

## Recovery and rollback limits

Additive migrations are not a reversible code toggle. Dropping the new tables/columns would destroy newly recorded evidence. Restoring an old bundle does not remove new SQL completion/review restrictions and can strand regular drafts. Prefer disabling new calls, preserving read access/work and using an owner-approved forward correction or maintenance mode. Do not relax immutability/RLS to regain green UI.

A database backup restore/PITR needs an operator-approved recovery plan and restore rehearsal. It may discard post-snapshot learner actions and needs protected export/reconciliation first; it is not an automatic safe rollback. Accepted scores and first sentences cannot be edited as a recovery shortcut. Retain quarantined generated build backups until separately approved for removal; generated artifact recovery cannot substitute for database recovery.

## Secret and live-provider decisions still required

Hosting target/runtime limits, secret manager/access/rotation, supported SDK and strict-schema compatibility, exact model snapshot, storage/privacy controls, retries/timeouts/output limits, daily call/spend policy, reviewed price/reservation accounting, real-run allowance and named reviewers remain unapproved. See [real-model quality gates](Vertical_Slice_03_Real_Model_Quality_Gates.md). No Hosted data was inspected or changed while preparing this plan.
