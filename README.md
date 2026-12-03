# English Vocabulary Habit

Private Next.js / TypeScript / Supabase application with the Learning Wizard, two-stage AI Coach, immediate recall, Day +7 evaluation, Admin AI configuration and usage, recoverable sessions, spaced reviews, Minimum Viable Day (MVD), and My Words history. Original sentences, first recalls and accepted assessments remain separate immutable evidence.

## Current development environment

Hosted migrations, owner bootstrap and functional acceptance have completed. The 3 December startup follow-up retains encrypted credentials and simplifies daily operation. Formal Slice 03 closure remains owner-controlled. Slice 04 is on hold.

- Hosted Supabase is the sole database for real application use. Next.js runs on loopback at **http://localhost:3000**.
- The original Local database is a protected historical archive. Do not start it for routine development or transfer its learner data, Auth or configuration to Hosted.
- Disposable Local test environments contain generated Auth users and synthetic evidence only.
- Public application hosting and production-mode Coach operation are outside the approved runtime.

Use the existing installed toolchain and lockfile. The inspected installation uses Node.js 22.13.1, Next.js 16.4.6, OpenAI SDK 7.55.0 and Supabase CLI 3.1.0. Docker or native PostgreSQL is needed only by the corresponding isolated tests. Do not reinstall dependencies or apply migrations merely to start the existing application.

## Hosted-backed local operation

`.env.local` is the sole everyday editable configuration. Use the non-secret fields in [.env.example](.env.example): public Supabase pair, exact existing owner/target/origin/installation binding, explicit application enable flag, and the absolute `COACH_CREDENTIAL_MANIFEST` locator. Keep this private file owner-only; identity and custody-location metadata should not enter Git. Copying the template does not provision an owner or enable AI.

The existing owner-only Hosted manifest and DPAPI CurrentUser payload remain encrypted in their approved custody location. The installed **system PowerShell 7** (`Program Files/PowerShell/7/pwsh.exe`), the original Windows owner profile and intact custody files are prerequisites. No password entry, plaintext secret file or execution-policy override is used. The loader verifies owner-only access, checksum and target binding, then passes only the service-role credential and OpenRouter key to the server process. Operator/database/recovery credentials are excluded. Missing credentials, conflicting inherited configuration and test contamination fail closed. There is no legacy pilot fallback.

From the repository root in a normal terminal without inherited test or credential overrides:

```powershell
npm run dev
node --experimental-strip-types scripts/coach-hosted-local.mjs status --daily
```

Use `status --daily` from another terminal for a read-only configuration handshake. To shut down, use Ctrl+C in the foreground launcher, or the ownership-checked command below. Restart with `npm run dev` after shutdown. An occupied port or live recorded PID causes a startup failure; never kill an unrelated process or delete PID records to bypass it.

```powershell
node --experimental-strip-types scripts/coach-hosted-local.mjs stop --daily
```

These commands validate the target and configured owner. Startup does not provision, migrate, repair configuration, request provider metadata, grant live approval or generate feedback. The operator-only `disable` action latches application and database controls; it is not ordinary cache cleanup. Never remove disable sentinels or PID records as disposable files.

The managed child suppresses automatic dotenv merging and retains `.next-hosted-local` and the committed declaration paths. `COACH_LIVE_ENABLED` preserves the existing explicit state; startup never grants database approval or clears either emergency control. Credentials stay out of arguments, diagnostic output and browser bundles. Commands without `--daily` retain the separate operator-supplied process-environment interface for recovery; they do not load the daily file. Do not merge `.env.pilot.local` or original Local credentials into Hosted configuration. Preserve that historical file pending separate protected-archive approval, alongside Local disable controls, operator custody and recovery evidence.

Opening Admin or validating a route can request external provider metadata. Live generation requires the approved database and application controls and explicit learner action. Free-only routing, provider pinning, UTC allowance, no paid fallback and no implicit generation retry remain enforced.

## Proportional verification

Keep verification environments separate from real learner storage and run resource-intensive suites sequentially. Select only checks affected by the change.

| Capability | Existing entry point | Boundary |
| --- | --- | --- |
| Unit/database contracts | `npm test` | Synthetic PGlite and fake provider transport |
| Native concurrency | `npm run test:concurrency` | Temporary native PostgreSQL cluster |
| Authenticated runtime | `npm run test:runtime` | Generated disposable Supabase/Auth/browser fixtures |
| Isolated browser acceptance | `npm run test:e2e` | Existing disposable wrapper: generated credentials, separate port 3004 server and unique evidence output |
| Offline AI contracts | `npm run eval:offline` | Synthetic software contracts; no educational-quality result |
| Static checks | `npm run lint`, `npm run typecheck` | Existing installed tooling |
| Isolated build | `node --experimental-strip-types scripts/verify-compatibility.mjs build` | Sanitized environment and separate generated output; no application deployment |
| Disposable manual Coach fixture | `npm run coach:local` | Synthetic fixture; operator supplies disposable test credentials |

The fixed-category `scripts/verify-compatibility.mjs` wrapper also provides sanitized child environments and uniquely named logs for relevant checks. Its `roles` category retains the infrastructure restriction below.

**Commands requiring additional care:**

- Default direct Playwright invocation is deliberately rejected. `npm run test:e2e` supplies a generated isolated config and never reuses the real application. Do not override that boundary with a real account or target.
- `npm run test:database:local` creates a generated database using the fixed original Local container infrastructure. It is not automatically authorized just because its database name is disposable. Do not use the protected archive as an implicit test target.
- `scripts/pilot-local.mjs`, `scripts/openrouter-acceptance.mjs` and `scripts/pilot-acceptance.mjs` retain historical Local/recovery context. Acceptance scripts can mutate learner workflows or contact providers; paid acceptance is currently paused. They are not routine regression commands.
- Never use real Hosted storage for synthetic-write tests. No test command grants migration, provisioning, provider or archive-access authorization.

## Artifacts and retained evidence

Keep source, fixtures, versioned evaluation datasets and historical review packages. Use existing ignored verification output directories with unique run names; reserve `.env*` names for configuration and required controls. Preserve active `.next-hosted-local`, `.coach-disable`, private environments and recovery resources.

Historical evidence relocated during approved maintenance remains in protected owner-local storage. Its private crosswalk preserves original relative paths, metadata and checksums. Historical report paths are historical references, not a promise that those workspace files still exist. The accepted replacement login screenshots do not recover the overwritten originals.

Do not overwrite prior reports. The evaluation CLI's optional `--out` can currently replace an existing file: choose a new output path and verify it is unused. Its writer implementation remains deferred; only the explicitly approved Hosted startup consolidation is in scope.

## Requirements and operational history

- [Approved Routine](docs/English_Vocabulary_Habit_Routine_v1.1_EN.md) and [MVP requirements](docs/English_Vocabulary_Habit_App_MVP_Approved_v1.0.md).
- [Slice 03 decisions](docs/Vertical_Slice_03_Product_Architecture_Decisions.md) and [compatibility operator contract](docs/Slice_03_Hosted_Compatibility.md).
- [Compatibility verification and permanent incident record](docs/Slice_03_Hosted_Compatibility_Verification.md).
- [Migration workflow](docs/Supabase_Migrations.md): retain all five accepted migration files unchanged; database operations require their own authorization.
- [Admin operational history](docs/Admin_AI_Configuration.md), [original Local pilot](docs/Real_AI_Local_Pilot.md) and [runtime development history](docs/Runtime_Development_Fixes.md).
