# Local Admin AI configuration

> **Operational status — 2 December 2026:** Hosted Supabase is now the sole real-use database, with Next.js running locally on port 3005 through the protected operator context described in the [current README](../README.md). Admin uses the private configuration store and scoped RPCs. The original Local startup and DDL procedures below are historical/recovery material; do not run them against the protected Local archive or import its configuration into Hosted. Admin catalog loading and route validation can contact provider metadata APIs, and saves modify configuration. These actions require their applicable authorization. Historical results and paths below remain unchanged; the private maintenance relocation crosswalk records archived evidence locations.

Compatibility candidate: see [new private-store runtime and separately authorized transition/bootstrap](Slice_03_Hosted_Compatibility.md). The historical setting/DDL instructions below are retained for recovery context and must not initialize or override the new contract.

Open **http://localhost:3004/admin** after signing in as the existing local owner. The main navigation shows Admin only to that owner. Start/stop the local application with:

```powershell
node --experimental-strip-types scripts/pilot-local.mjs start
node --experimental-strip-types scripts/pilot-local.mjs stop
```

Docker Desktop and the existing local Supabase stack must be running. Continue using the ignored `.env.pilot.local`; no keys belong in Admin or source control. This feature is intentionally restricted to the local development owner, not enabled by `next start` in production.

Search the current free catalog or enter an exact `author/model:free` ID. Choose an eligible provider, review its privacy information, acknowledge a changed route, and click **Validate and Save Configuration**. Metadata refresh/validation makes no generation request. Saved changes take effect without restarting Next.js. Metadata compatibility is not proof of linguistic quality or a guarantee that a provider will produce a valid response.

## Local setup is separate from a Git checkout

Committing or cloning this code does **not** apply migrations, provision Auth, copy private environment files, or reproduce the local Admin database setting/policy. `start` verifies an already-configured instance; it does not initialize, reset or repair one.

Required setup for another local instance, with separate owner approval before any database upgrade or generation:

1. Verify the local Supabase project/container and loopback ports, existing migration history and backups. Apply only approved migrations in order: `20261114000100_vertical_slice_01.sql`, `20261114000200_vertical_slice_02.sql`, `20261120000100_vertical_slice_03_persistence.sql`, `20261120000200_vertical_slice_03_day0_security.sql`. Never reset an existing application database to install this checkpoint.
2. Provision the single local Auth owner privately. In ignored `.env.pilot.local`, configure `OPENROUTER_API_KEY`, `COACH_PILOT_OWNER` (that account's UUID), `COACH_PILOT_EMAIL`, `COACH_PILOT_PASSWORD`, a unique private `COACH_FREE_PILOT_ID` matching `orfree_` plus 32 hexadecimal characters, `COACH_PILOT_PROVIDER=openrouter`, and `COACH_LOCAL_LIVE_ENABLED=1`. Use local values; no real UUID, password, marker or key belongs in a versioned example. Service credentials are obtained server-side from the verified local Supabase stack.
3. An authorized local operator must explicitly initialize or restore `vocabulary.coach_route` and the matching private policy. Validate an explicit free model/provider with `inspectFreeModel`, review/acknowledge privacy, and prepare `SavedConfiguration` with a fresh revision, the validated route, actual update timestamp and `daily_request_limit: 20`. The reviewed `configurationSaveSQL` transaction and `dynamicPolicySQL` template in `src/features/admin/configuration.ts` define the required policy version 2, identity marker, locking and quota rules. Execute this only through the existing fixed-target local administrative boundary, using the current stored revision (or `initial` for an unconfigured database). Inspect emergency-disable controls first and never bypass them. Alternatively restore approved private configuration from the private operator backup; never distribute that backup in Git.
4. Run the launcher's `preflight`, then `start`. Preflight checks the exact migration baseline, single owner, private marker, selected zero-price route, matching policy body, limits and disabled state without generating feedback. An owner who is not provisioned/allowlisted cannot bootstrap access by opening `/admin`.

The legacy `setup-free` command describes the earlier transition from the disabled paid pilot to the original fixed Baidu allowance. It is **not** a clean-install/bootstrap command for the current NVIDIA/daily-limit configuration. Do not run historical acceptance scripts to recreate configuration or verification: they can use actual learner storage and, when explicitly authorized, generation requests. Migration files deliberately leave provider calls disabled; they do not embed the private owner configuration. Hosted deployment and production-mode Admin/live-provider enablement remain outside this personal local checkpoint.

## Persistence and safety

- The single selected route lives in the existing PostgreSQL database setting `vocabulary.coach_route`. The existing private pilot policy reads the setting directly from `pg_db_role_setting`, avoiding connection-session caching. There is no new table, migration, public RPC or privilege grant.
- Local configuration writes use the existing `supabase_admin` role through a server-only, fixed-target Docker adapter. Supabase's ordinary `postgres` login cannot set this custom parameter. Reads use `postgres`. Browser and service roles cannot perform configuration writes.
- Page access, catalog actions, reads and writes authenticate the configured owner. The adapter verifies a local Docker daemon, exact container and expected published database port. The only alternate target is a protected, generated disposable test stack.
- Saves and claims share the owner transaction lock. Physical no-op workflow writes retain the existing repeatable-read/serializable fencing without changing logical revisions or evidence. A revision token rejects stale Admin saves.
- An unexpired claim blocks saving. Switching model/provider is also blocked while an accepted Day 0 evaluation still needs its accepted correction. Completed workflows retain their original results/provenance. Accepted Day +7 evaluations are never replaced. Workflows without accepted evaluations may use the new route.
- All OpenRouter attempts across selected models/providers share an owner-configurable daily allowance (initially 20). Failures, expired claims and explicit retries count. Model changes and restarts do not reset usage. UTC midnight begins a new accounting bucket; lifetime records remain intact. The separate OpenAI ledger/reservation is preserved.
- Exact free IDs, current endpoint availability, all reported pricing fields, schema support and conservative context/output limits are checked before saving. Generation rechecks the exact route and acknowledged privacy metadata, pins that provider, prohibits fallback and sets maximum input/output/request prices to zero. Provider-default reasoning avoids sending unsupported reasoning overrides. Local Coach output validation remains unchanged.
- ZDR status requires an exact free-model/provider entry in the public registry; a paid counterpart is insufficient. Otherwise retention is described as unverified. Policy/terms links and changed privacy implications require acknowledgment. No human-validated quality claim is made.
- The application sentinel and database emergency disable remain effective. Admin cannot clear them. The launcher preserves the selected route and verifies the dynamic policy on restart.

Documented metadata sources: [model catalog](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties), [model endpoints](https://openrouter.ai/docs/api/api-reference/endpoints/list-all-endpoints-for-a-model), [providers](https://openrouter.ai/docs/api/api-reference/providers/list-all-providers), [provider routing](https://openrouter.ai/docs/guides/routing/provider-selection), [retention registry](https://openrouter.ai/docs/guides/features/zdr).

## Files in this feature

Added:

- `src/app/admin/page.tsx`
- `src/features/admin/actions.ts`
- `src/features/admin/authorization.ts`
- `src/features/admin/configuration.ts`
- `src/features/admin/metadata.ts`
- `src/features/admin/panel.tsx`
- `src/features/admin/store.ts`
- `src/features/admin/test-metadata.ts`
- `src/features/coach/openrouter-catalog.ts`
- `src/features/coach/route-selection.ts`
- `src/lib/local-postgres.mjs`
- `tests/admin.test.mjs`
- `tests/helpers/admin-contract.mjs`
- `tests/runtime/admin.test.mjs`
- This document.

Modified:

- `src/components/shell.tsx`
- `src/features/coach/openrouter-provider.ts`
- `src/features/coach/pilot-config.ts`
- `src/features/coach/pilot-runtime.ts`
- `src/features/coach/service.ts`
- `scripts/pilot-local.mjs`
- `tests/concurrency/postgres.test.mjs`
- `tests/helpers/disposable-coach-stack.mjs`

The previous uncommitted Slice 03 changes are retained. No package, lockfile, engine prompt/rubric, learning/review UI, migration or build-configuration changes were made for this feature.

## Original Admin verification (before the daily-limit amendment)

The offline catalog fixtures are synthetic metadata only; they never invent assessments. Authenticated browser acceptance uses generated disposable Supabase stacks, validates the real database write role, switches model and provider, checks acknowledgment/rejection/authorization and verifies persistence after a Next.js restart without generating feedback. Native tests cover shared lifetime accounting, immutable history, busy/stale saves, database privilege denial, emergency disable and save/claim races at all three transaction isolation levels.

| Check | Actual result |
| --- | --- |
| `npm test` | 149 passed, 0 failed/skipped; final focused Admin assertions also passed (4 tests) |
| `npm run test:concurrency` | 51 passed, 0 failed/skipped, including model-switch races at all three isolation levels |
| `npm run test:database:local` | 1 passed, 0 failed/skipped, real roles and strict schema checks |
| `npm run test:runtime` | 48 passed, 0 failed/skipped; fresh disposable authenticated stacks |
| `npm run eval:offline` | 40 passed, 0 failed; software contracts only |
| Lint / typecheck | Passed |
| `npm run build` | Passed using unchanged Turbopack; compilation, TypeScript and static generation completed; `/admin` included |
| `git diff --check` | Passed; existing Git line-ending advisories only |
| Original local Admin | Owner sign-in, save, reload and desktop/mobile checks passed; no horizontal mobile overflow or key in HTML |
| Original evidence | Digests/counts of all 11 learner/evidence tables unchanged after initialization |
| Original security | Private-policy access denied, trusted-only claims, row-level correction reveal gate and four-table RLS verified |
| Existing migrations/backup | Both accepted Slice 03 migration hashes and preserved backup checksum unchanged |

The original model remains `baidu/ernie-5.5-flash-preview:free` / Baidu. Actual usage is **9 of 10 OpenRouter attempts, 1 remaining**. The separate failed OpenAI call and **$0.40** reservation are unchanged. One remaining attempt cannot cover both a new evaluation and its correction; changing models does not change this limit. Any allowance extension requires a separate owner decision.

Meaningful intermediate results: filesystem restrictions initially blocked the disposable Supabase CLI telemetry file and public catalog network access; authorized reruns succeeded. Early browser assertions needed stable dropdown names and the actual active-model text. The Supabase configuration-role failure was reproduced, then corrected without granting privileges. A delayed metadata response overwrote a save message; the UI now fences that message. The first native run exceeded its existing suite deadline; subsequent complete runs passed without increasing timeouts or removing assertions. A separate experimental native bootstrap stalled and was discarded in favor of the established harness; only its verified temporary cluster was stopped. A new assertion was corrected to check the provider's typed error code rather than its deliberately generic message.

An already-running original development process returned a generic save error even though the identical rollback-only transaction succeeded. A successful production build and clean development-server restart resolved that boundary; no database/configuration workaround was applied and the precise prior process/cache cause remains unproven. Subsequent model saves require no restart. The correction read gate was verified against its actual row-level RLS design; it does not revoke the correction column itself.

No new AI generation requests (free or paid), dependencies, migrations, hosted changes, deployment, application-database reset, Git commit or push occurred. Earlier backups were preserved. The original local application was left running on port 3004.

## Daily usage and navigation amendment

The owner approved replacing the temporary lifetime allowance with a **20-request daily OpenRouter limit**, editable in **AI Usage & Limits**. This amendment supersedes the ten-attempt allowance described in the original verification record above. The owner-selected NVIDIA model is preserved.

The section displays the current UTC day, today's reserved generation attempts, daily limit/remaining requests, lifetime attempts, successful/failed counts, in-progress calls and next UTC reset. **Refresh usage** refreshes this snapshot without generating feedback. Valid limits are whole numbers from 0 to 1000; zero pauses new generation. Lowering below current usage gives zero remaining, without deleting or reclassifying earlier attempts. Saving a limit requires the same authenticated owner, revision and emergency-disable checks as route changes. Switching models preserves the saved limit.

`daily_request_limit` is stored alongside the route in the existing database setting. Private policy version 2 acquires the existing owner transaction lock and supplies the daily allowance to the unchanged trusted claim RPC. That RPC's physical workflow writes retain stale-snapshot fencing at repeatable-read/serializable isolation. Its existing UTC `budget_date` is the reservation accounting day; a claim statement keeps that day if it briefly waits across midnight. New statements on the next UTC day use the new bucket. There is no caller-controlled timezone or clock override.

The accepted RPC counts all providers and reserved cost in its daily guards. The policy offsets only the already-recorded non-OpenRouter call count and existing reserved cost, so the remaining request capacity is precisely the configured OpenRouter allowance. New reservations remain **$0**, OpenAI stays disabled, and its historical $0.40 reservation is unchanged. No paid allowance or fallback is introduced. The existing per-stage ten-attempt guard is retained. External OpenRouter/provider availability and rate limits are separate from the application allowance.

Day 0 displays a warning when fewer than two requests remain for a new evaluation/correction pair, or no request remains for a pending correction. Work stays saved; no false session completion or fabricated result is introduced. Reveal of an already-prepared correction needs no generation request. Day +7 review completion remains independent of AI.

Navigation inspection found the root layout's Suspense and root `loading.tsx`, plus route-specific loading files for the existing learner pages, but none for Admin. The exact reported insight was not consistently reproduced: baseline browser navigation already exposed the generic fallback under Next's development navigation pause. Added `src/app/admin/loading.tsx` below the shared layout and a small Suspense boundary around the asynchronous owner-only navigation link. `connection()`, fresh authentication, navigation checks and Next configuration remain unchanged. Auth/private information is never cached across users. The authenticated browser test asserts the Admin-specific fallback while dynamic data is paused, then successful authorized content after release.

Files added for this amendment: `src/features/admin/usage.ts`, `src/app/admin/loading.tsx`.

Files modified for this amendment: `src/features/admin/configuration.ts`, `store.ts`, `actions.ts`, `panel.tsx`; `src/features/coach/contracts.ts`, `repository.ts`, `panel.tsx`, `service.ts`; `src/components/shell.tsx`; `scripts/pilot-local.mjs`; `tests/admin.test.mjs`, `tests/helpers/admin-contract.mjs`, `tests/runtime/admin.test.mjs`; this document.

Synthetic fixtures cover old/current/future UTC buckets, expired/stale attempts and expired running leases without rewriting them, preserved OpenAI cost, new-day exclusion of old requests, shared model/provider limits, decreases/increases, unauthorized writes, emergency disable and simultaneous final-slot claims at all isolation levels. No model generation is used for these checks.

| Amendment verification | Actual result |
| --- | --- |
| Unit contracts | 150 passed, 0 failed/skipped |
| Native database/concurrency | Final isolated run: 55 passed, 0 failed/skipped |
| Authenticated runtime | Initial full command: 46 passed, 2 failed (the first-day MVD case and its parent suite); clean isolated Dashboard/Review/MVD rerun: all 10 passed, 0 failed/skipped. All 48 distinct checks therefore covered by passing suite runs; the first full command itself did not pass. |
| Local PostgreSQL roles/schema | 1 passed, 0 failed/skipped |
| Offline evaluation | 40 passed, 0 failed |
| Lint / typecheck / whitespace | Passed |
| Original configuration update | Approved daily limit 20 persisted; NVIDIA route unchanged; policy version 2 validated |
| Original evidence preservation | All 11 evidence-table digests/counts unchanged; separate OpenAI $0.40 reservation preserved |

At the configuration checkpoint (UTC accounting day **2026-11-26**, before the next reset at **2026-11-27 00:00 UTC**), OpenRouter usage was 9 today/lifetime, 6 accepted, 3 failed, 0 running, leaving 11 of 20 available. These are a dated verification snapshot; use **Refresh usage** for the current bucket.

Intermediate results were retained: an initial new synthetic fixture needed an explicit integer date-offset cast; another incorrectly assigned an error class to an expired terminal row, which the existing constraint correctly rejected. Fixtures were corrected without changing constraints. A new malformed-null limit assertion prompted fail-closed validation of explicit null. Stale terminal calls were included in unsuccessful reporting. Two native runs that overlapped heavy runtime/unit work exceeded the existing 240-second deadline; serial execution completed in about 124 seconds. No deadline was raised or assertion removed. The first-day MVD heading exceeded its five-second assertion once during the overlapping run; the entire suite then passed in a fresh isolated rerun with the unchanged assertion. Resource contention is consistent with these results, but no precise OS-level cause is claimed.

The production Turbopack build passed on its first attempt: compilation, TypeScript, nine generated pages and final page optimization completed. No artifact quarantine, bundler change or dependency change was necessary.

Final checks in the actual original owner application passed: saving daily limit 20 through the UI, refreshing usage, reloading the saved limit, displaying the Admin-specific fallback under Next's navigation pause, and navigating Review → Admin. No recurrence of the reported insight was observed on these paths; the initial exact insight was not reproduced, so no framework root cause is claimed. No credentials appeared in the page. A second comparison confirmed all 11 evidence-table digests/counts unchanged after browser checks, and both accepted Slice 03 migration hashes remained unchanged.

The original application is running at **http://localhost:3004/admin**, with NVIDIA selected, daily limit 20, 9 requests used in the verified UTC bucket and 11 remaining. Its launcher validates the persisted daily policy rather than restoring a ten-request lifetime cap. Use **Refresh usage** after UTC rollover or another tab's actions. No full production-readiness or educational-quality claim is made.

The amendment uses no new dependency, table, public RPC, migration or migration-history entry. The local private-policy configuration and existing database setting are the only database changes. No learner evidence, original dates, schedules or historical results were rewritten. No live generation request (free or paid), Hosted Supabase change, database reset, commit or push occurred. Slice 04 was not started.
