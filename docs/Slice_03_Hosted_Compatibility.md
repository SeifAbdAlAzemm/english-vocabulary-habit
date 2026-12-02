# Slice 03 compatibility candidate — operator contract

This candidate supports a local development application connected to an explicitly authorized Supabase target. It is not owner acceptance, Hosted release, public hosting authorization, Local cutover authorization, or approval to generate AI. Historical reports remain historical evidence. No private configuration is distributed here.

## Implementation and privilege boundary

Apply the four immutable accepted migrations in order, then `20261127000100_slice03_hosted_configuration.sql`. This additive migration creates an empty `coach_private.configuration` store and nullable `coach_calls.dispatched_at`. It replaces effective claim/guard/state implementations while preserving public claim, finish, choice and reveal signatures. Existing learner evidence, prompts, rubric, pure engine, dependencies and lockfile are unchanged.

The private row binds owner, target UUID, environment, origin, installation marker and runtime profile immutably. Local/Hosted permit one owner; disposable owners must share a single synthetic binding. Provisioned defaults: allowance 20, no route/acknowledgment, no approval and no mock enablement. Allowance is integer 0–1000. Route saves require an exact validated free route and matching privacy token. Known acknowledgment times are preserved; unknown historical times stay null. Policy version 3 uses this row. The no-argument v2 policy becomes `{}`; the retained database setting is recovery material only.

All five new public functions return JSONB, are `SECURITY DEFINER`, owned by `postgres`, with empty search paths and qualified references. Only `service_role` receives execution:

| RPC | Arguments | Internal result |
| --- | --- | --- |
| `coach_configuration_read` | `p_owner uuid, p_target_id uuid` | Binding, configuration, controls, owner usage, active/pending counts |
| `coach_configuration_save_route` | above, `p_expected_revision text, p_route jsonb, p_privacy_ack jsonb` | Updated state |
| `coach_configuration_save_limit` | above, `p_expected_revision text, p_limit integer` | Updated state |
| `coach_emergency_disable` | `p_owner uuid, p_target_id uuid` | Latched status |
| `coach_dispatch_check` | above, `p_call uuid, p_token uuid` | Allowed/denied; revision/route on success |

Browser roles and `service_role` have no private table access or private-function execution. Operator-only functions: `provision_configuration(uuid,uuid,text,text,text,text)`, `import_local_v2(uuid,uuid,text,jsonb)`, `set_live_approval(uuid,uuid,text,boolean,text)` and `clear_emergency_disable(uuid,uuid,text,text)`. Internal policy, validation and fencing functions have no application grants. The service credential remains broadly privileged outside this application boundary; keep it server-only. Server actions derive the owner from Auth and accept no browser-supplied target/owner. Browser DTOs exclude binding/control internals and leases.

`src/lib/supabase/coach-target.ts` verifies the explicit mode, intended project origin, target UUID, installation marker, credential and database handshake. Local is fixed to loopback 54321; disposable uses another loopback port and exact offline fixture marker; Hosted requires the intended HTTPS Supabase project origin. Missing/mismatched values fail closed. Production execution is rejected. A key alone cannot select a target or authorize generation.

## Locking, dispatch and accounting

Common order: owner transaction advisory lock → physical configuration-row no-op write → physical owner-wide workflow no-op writes → relevant workflow/call locks. Physical fencing preserves logical revisions/update times. Acquire policy after fencing. READ COMMITTED sees the current locked state; stale REPEATABLE READ/SERIALIZABLE transactions fail with `40001`, requiring an explicit fresh transaction, never a speculative provider retry. Configuration CAS conflicts fail with `CONFIG_STALE`. Fencing also works without existing workflows. Application roles cannot bypass it by direct DML.

Route/limit saves remain blocked during unexpired claims; model/provider changes remain blocked while an accepted Day 0 evaluation needs correction. Emergency disable can latch during active work and blocks later dispatch authorization and ordinary saves. Latch clearance and live approval remain separate operator actions. Approval covers the validated free-only routing policy; ordinary route/limit saves neither grant it nor clear disable.

After fresh route/privacy metadata validation, immediately before generation, recheck application enablement/sentinel and consume database dispatch authorization. Validate binding, owner, running call, token, fresh lease, pinned route/versions/limits and controls. The first physical marker update consumes the opportunity. Denied, duplicate or uncertain authorization sends no request and is not automatically retried. A crash after consumption may spend allowance without sending; accounting deliberately remains conservative. No transaction spans provider I/O. Already-authorized bounded requests may finish; valid results may commit after disable under existing lease/token/atomic-link checks. Legacy in-flight claims are not rewritten to fabricate dispatch evidence.

`COACH_LIVE_ENABLED`, when present, strictly overrides the retained Local `COACH_LOCAL_LIVE_ENABLED` flag; `0`, empty or malformed never enables. Only Local may use the legacy flag when the new flag is absent. Hosted requires its explicit new flag. Target sentinels and database controls still apply independently; launchers never set either enable flag.

Reuse `coach_calls`: all OpenRouter routes share owner UTC daily allowance; failures, expired attempts and explicit retries count. Zero blocks new generation; reductions below usage yield zero remaining. Model changes/restarts do not reset usage. Ten attempts per stage remain. The claim statement's UTC date is used consistently for policy and budget attribution, even across a midnight lock wait; lease freshness uses wall time after waiting. Historical OpenAI reservations remain separate and unchanged; USD 0.40 reserved is not a confirmed charge.

## Separately authorized Local transition — not executed

1. Approve exact target/source/migration hashes. Quiesce generation with existing controls without stopping an unowned process. Record actual database/file disable states. Allow bounded work to finish or expire, retaining incomplete workflows.
2. Privately verify owner, original marker, migration history, exact effective v2 policy/body hash, `vocabulary.coach_route`, selected route, privacy acknowledgment, allowance, revision and known timestamps. Capture encrypted recovery backup plus read-only original-column snapshots of all eleven evidence tables. Never reset/recreate the learner database or invent an acknowledgment timestamp.
3. Save the private verified snapshot before installing the additive migration. Installation retires v2 and fails closed until import. Compare original migration hashes and review all evidence before applying anything.
4. Under operator authority, call `coach_private.import_local_v2` with verified owner, newly recorded immutable target UUID, fixed Local origin and JSON snapshot. Required keys: `configuration` (exact retained setting), `owner_id`, `policy_version: 2`, `installation_marker`, `verified_policy_hash`, `emergency_disabled`; optional `privacy_acknowledged_at` only when independently known. Import compares the setting, validates values and imports once; supplied SQL is never executed. Preserve the union of existing disable controls and retain the legacy application sentinel. Route/limit/revision/update time and known acknowledgment time are preserved; live approval remains false.
5. Verify all eleven evidence hashes, configuration, disabled state, retirement, ownership/grants/RLS. Privately configure explicit Local target fields. `pilot-local.mjs preflight` / `start` verify the new handshake without setup/repair/approval. CLI `setup-free` is retired. Retain the fixed-target adapter, exported legacy helpers, old setting/policy snapshot, private environments and recovery artifacts.
6. Owner review, independent educational gate, explicit free-policy approval and target-specific application enablement come later. `.coach-disable/<target UUID>` and existing Local `.env.pilot.disabled` both block generation. Launcher `disable` writes the target sentinel and latches the database; it never clears either.

Recovery fails closed. A failed atomic migration/import rolls back its transaction. A successful migration with failed import leaves the new authority empty/disabled. Preserve evidence and fix/import separately. Never reinstall an active v2 policy alongside v3. A source/schema rollback requires a coherent reviewed plan and private pre-upgrade material; automatic drops, resets, latch clearing or evidence rewrites are not recovery steps.

## Separately authorized Hosted bootstrap — not executed

Later read-only target verification must establish intended project, PostgreSQL/extensions/version, applied migration hashes/history, `postgres` DDL ownership capabilities, API-exposed schemas, service grants, Auth identity, keys, RLS and existing data. General Supabase RPC/definer capabilities do not prove this target's current setup. Review backup/recovery evidence first. No additional paid project is required or presumed.

Platform references: Supabase documents [definer search paths and explicit execution grants](https://supabase.com/docs/guides/database/functions) and [server-only elevated keys, role mapping and table grants](https://supabase.com/docs/guides/getting-started/api-keys). These explain general capabilities; they do not verify the intended Hosted project.

Keep five actions separate: migration installation; operator owner/binding provisioning; authenticated Admin route/privacy/limit configuration; operator free-policy live approval plus target-specific application enablement; actual generation testing/educational acceptance. Provisioning selects no route or live/mock enablement. Never automatically copy Local private values to Hosted.

An approved operator provisions the verified Auth UUID through the private provisioning function, with a new Hosted target UUID, `hosted_` marker, verified project origin and `free_v1`. Configure process environment privately using `.env.example` names only. Hosted-backed local commands: `node --experimental-strip-types scripts/coach-hosted-local.mjs preflight` / `start` (localhost:3005). Startup uses the explicit supplied environment, rejects production/test contamination, and performs no migrations, setup, metadata requests or generation. Approval/clearance use private functions with current revision and explicit reference, never ordinary Admin saves.

## Read-only release evidence and remaining acceptance

Use an approved read-only operator with existing SELECT/catalog visibility; do not broaden app grants. In one consistent read-only transaction run `slice03_legacy_snapshot.sql`, where applicable `slice03_coach_snapshot.sql`, and after installation `slice03_release_checks.sql`. Use UTF-8, explicit UTC formatting, identical original-column projections, canonical JSON and deterministic ordering. Compare exact table counts/hashes before/after under quiesced writes. Store manifests privately in restricted encrypted storage; hashes/identities still require private handling. Never invoke mutation RPCs or private policy functions to collect evidence.

Seven legacy projections preserve original sentences/notes, recall, schedules, session intervals/drafts/history and MVD metadata. Four Coach projections preserve accepted results, choices/reveals, leases/provenance, recalls and annotations. Check additive `dispatched_at` separately. Release checks include versions, function ownership/search paths/grants, RLS, correction visibility/invoker view, configuration integrity/binding and disabled counts, old-policy retirement, constraints and indexes.

Require owner candidate review, synthetic verification evidence, privately rehearsed recovery with matching hashes, separately authorized target verification/cutover/bootstrap and authenticated manual acceptance of Admin/Wizard/Day +7/Review/MVD/history/account switching. Independent real-model educational quality remains separate; offline contracts establish software behavior only. No replacement model or evaluation runner is introduced.

Maintenance 01 receives the changed-file and retained-artifact inventories. Deleting adapters, legacy helpers/settings/snapshots, historical reports, private environments or compatibility evidence requires separate owner review. No cleanup/consolidation is included.
