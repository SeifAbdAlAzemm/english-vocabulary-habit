# Slice 03 compatibility implementation and disposable verification

Candidate prepared 27 November 2026; verification resumed 28 November 2026 (Africa/Cairo). Owner review, Local cutover, Hosted bootstrap and live/educational acceptance remain separate. This report records this implementation; earlier reports remain historical evidence.

**Current status: focused import fix verified; protected Local backup and isolated restoration rehearsal completed; awaiting owner review.** The later 28 November import/recovery supplement below records the current migration hash, focused results and a private-metadata diagnostic disclosure requiring review. Earlier full runtime 48/48 and unit 158/158 results remain historical applicable evidence, not reruns of the amended candidate. The historical screenshot loss remains permanently disclosed and owner-accepted below. This status is software verification, not owner acceptance, educational quality approval or Hosted release.

**Permanent historical record — original screenshot contents lost.** The isolated Playwright config used a new output directory, but the former `tests/e2e/slice.spec.ts:30` and `:34` hard-coded `test-results/login-desktop.png` and `login-mobile.png`. The executed spec wrote these existing files at 21:19:15 Cairo on 27 November; their creation times were 14 November. No pre-run hashes were recorded and no alternate matching login PNGs were found in the searched workspace. Their prior byte content cannot be verified or restored from available evidence. Verification stopped at that point and the browser run completed its owned teardown. No speculative restoration or deletion was attempted.

Owner-approved regenerated SHA-256 values: desktop `9FCBE06514D09B4788387E35F5D73403B2A72ACEF88A8E51439EDEAE274A99C3`; mobile `0A58E70C7750EDF9AF7CAB9EE85579787FF6595AB61D38DA8C36DB0BDA53A6A3`. These are public login screenshots, not learner database evidence. On **28 November 2026 the owner explicitly accepted the regenerated screenshots, approved permanently recording the loss of the originals, and authorized completing compatibility verification**. This acceptance does not recover the original bytes or approve other evidence changes. Both writes now use `testInfo.outputPath`; each isolated browser invocation gets a new output/config directory and asserts the hashes, sizes and write times of all preexisting `test-results` files remain unchanged. Verification resumes under the same Local/Hosted/live-AI restrictions.

## Baseline and implementation

Initial branch `master`, HEAD `8072e902c954f862331d200246c2f7d46d8de2ee`, clean working tree; original Slice 03 implementation `ccbb6ab`. No conflicting Maintenance 01 edits were present. The proposed migration version was available and ordered after the four accepted files. Required routine/MVP/kickoff/architecture/Admin/pilot/release sources and effective implementation/tests were inspected. Read-only Git inspection was used; no branch/index/history change was made.

The private table, five scoped service RPCs, target authorization, disabled provisioning/import, independent approval/emergency controls, final consumable dispatch authorization and read-only verification package are implemented. See [operator contract](Slice_03_Hosted_Compatibility.md) for exact RPC signatures, permissions, locking and transition/bootstrap instructions. Routine Admin persistence uses RPCs; the Docker adapter remains recovery material. Public claim/finish interfaces and learner choice/reveal protections are preserved. A nullable dispatch timestamp is the approved durable single-use marker; it shares the original call ledger and cannot be reset or changed on terminal evidence.

Additional necessary implementation details: a pure target validator allows testing without server imports; asynchronous provider permission checks preserve the disabled-state contract before opening workflows; disposable-only `mock_policy` supports existing synthetic contract variants without reinstating a mutable legacy policy function. Runtime/Hosted-local/build output directories are distinct. ESLint ignores generated output; Next adds required generated-type includes in `tsconfig.json`. Verification logs/config and configured Playwright output live outside Next-owned output; the two hard-coded screenshot exceptions above were missed. Earlier command logs remain at their original paths. No new dependency, architecture layer or provider abstraction was added.

| Migration at completed broad verification, before the focused fix below | SHA-256 |
| --- | --- |
| `20261114000100_vertical_slice_01.sql` | `C041CD06B681A1CE2C3E9703B911943CCC1E38120D34C98FF997A480CFCA30D1` |
| `20261114000200_vertical_slice_02.sql` | `05B43A583A8B48318576FC6DCC51235909697BD35E1BF84575CFDD3748DDCFB3` |
| `20261120000100_vertical_slice_03_persistence.sql` | `9F6B5534632159AE7AC10A350D361FEA83F101D18E0FFFE0500BFA480CE0E5DE` |
| `20261120000200_vertical_slice_03_day0_security.sql` | `341C13DB202A478F6CAE8A7714FB81FFD5B61230F144FCBDCE03C18374573487` |
| `20261127000100_slice03_hosted_configuration.sql` | `AB1B75182E1A27534B950D6723ED46FF5008DF7E2430B389966BE62A67E88A65` |

The first four hashes match the initial recorded values. The pure engine, prompts/rubric, package manifest/lockfile and accepted migrations have no diff.

## Safe targets and executed gates

Commands run from the repository root through `node --experimental-strip-types scripts/verify-compatibility.mjs <key>`, which executes the exact package command below with a sanitized environment and retains complete output. Tests ran sequentially. Generated child environments exclude learner/provider/management/database credentials, Docker overrides and Node preloads; pinned Next dotenv processing is prevented from refilling them. Pure tests use PGlite/fake transport; concurrency uses a fresh loopback PostgreSQL 17 cluster. Role tests create one uniquely named disposable database via the verified local Docker infrastructure, query only that generated database, and drop only it. Auth/browser tests create isolated uniquely named Supabase stacks, generated Auth users, synthetic learner text and mock metadata/transport; only task-created resources undergo normal verified teardown.

The original six personal Supabase containers were inventoried read-only. Test ports were checked before use; no personal pilot was stopped or reused. No actual learner database was queried to establish test identity: the original cluster connection is used only for authorized CREATE/DROP of the unique test database. No Hosted target, provider metadata/authentication endpoint or live AI endpoint is used by these gates.

Final gate results and exact evidence filenames are recorded after completion below. Counts include Node parent-test counts; failures in parent tests are not additional independent scenarios.

## Investigated runs retained

Historical baseline: **46 passed / 2 failed** for the earlier full runtime command; a separate **10-check rerun succeeded**. These remain distinct historical observations and are not rewritten as a clean full run.

Earlier logs below are under `.next-compat-test/reports/`; newer logs are under `.compatibility-verification/reports/`.

| Run/log | Result and correction |
| --- | --- |
| `unit-1795803859050.log` | 151 total: 149 pass, 2 fail (one fixture scenario plus parent). Corrected unapproved live fixture mapping to disabled mock controls. |
| `unit-1795804306227.log` | 154 pass, 0 fail. |
| `unit-1795805103813.log` | 156 pass, 0 fail. |
| `unit-1795806050789.log` | 157 pass, 0 fail. |
| `unit-1795806137905.log` | 157 pass, 0 fail on final application controls/target validation. |
| `offline-1795804349534.log`, `offline-1795806186488.log` | Each: 40 software contracts pass, 0 fail; 0 human-reviewed labels. |
| `typecheck-1795803992523.log` | Exit 0 before final integration. |
| `native-1795804359678.log` | 60 total: 46 pass, 14 fail (13 new scenarios plus parent); native pg JSON argument serialization was corrected, without removing assertions. |
| `native-1795804552499.log` | 60 pass, 0 fail. |
| `native-1795805149865.log` | 65 total: 63 pass, 2 fail (one new UTC fixture plus parent); added the required integer cast to the date-offset parameter. |
| `roles-1795804752396.log` | 1 failed gate, Docker sandbox access denied; retried with authorized Docker access. |
| `roles-1795804770690.log` | 1 failed gate; restored cross-owner claim rejection before the unconfigured early return. |
| `roles-1795804796045.log` | 1 failed gate; strict lint caught volatile clock usage in a stable read and an unused variable. Corrected both. |
| `roles-1795804963448.log` | 1 pass; zero strict lint findings and read-only release checks pass. |
| `runtime-1795805335186.log` | 48 total: 45 pass, 3 fail, 0 cancelled/skipped: two independent failures plus one parent. Disabled mock configuration opened an empty workflow; fixed by awaiting database controls before open/claim. Admin restart navigation aborted while HMR was attached; test now navigates away before stopping its owned server and then asserts persistent state on a fresh navigation. No timeout or security assertion was weakened. |

All completed Node runs above reported zero cancelled/skipped checks.

## Evidence coverage and release boundaries

Fresh installs verify all five migrations, empty private configuration and no live/mock enablement, then explicitly provision synthetic owners. Slice 01/02 upgrades compare seven identical original-column projections, including first sentences, official recall, schedules, intervals, drafts/history and MVD. Configured Slice 03 fixtures compare eleven evidence tables, preserve custom allowance/revision/route/privacy/update time, unknown or known acknowledgment timestamps, emergency state, pending work, immutable accepted scores and the separate historical OpenAI USD 0.40 reservation. No reservation is treated as a confirmed charge.

Native tests cover shared owner locking; config-row fencing without workflows; both save/claim orders; concurrent saves; final-slot claims across workflows; duplicate dispatch; disable/claim/dispatch in both relevant orders; post-disable valid commit; lease freshness after lock waits; UTC yesterday/today/tomorrow attribution and session-timezone independence; reductions/increases/zero; all three isolation levels. Exact wall-clock midnight was not induced by changing system time: deterministic UTC date fixtures and statement-date/lease assertions cover the accounting contract without changing the host clock.

Actual disposable Supabase roles test private ACLs, operator-only authority, public RPC denial, cross-owner reads/writes, correction confidentiality/reveal, result immutability and strict `plpgsql_check` with zero warnings/errors. Read-only release SQL runs within `BEGIN READ ONLY` and invokes no policy/mutation function: all three scripts parse successfully; version, ownership, privilege, RLS, visibility, configuration/disabled, retirement, constraint and index checks are asserted. The role harness records its actually applied source versions in a synthetic migration registry; it is not evidence of remote migration history.

Remaining owner manual checks: inspect diff/migration hash and recovery artifacts; accept truthful unconfigured/disabled Admin and route/limit/usage reload; complete Wizard/Day 0 reveal/recall/Day +7 and AI-independent Review/MVD; verify history, recovery, account switching and Auth on the separately approved intended target. Do not replay generations to retest immutable accepted scores. Later separately authorized Local import or Hosted verification/provisioning, explicit approval/enablement, bounded generation testing and independent educational quality remain release gates. Offline contracts are not educational model-quality evidence. The local/Hosted launchers are implemented but were not run against an actual owner or Hosted project; such target-specific preflight remains unverified.

Maintenance 01: retain `src/lib/local-postgres.mjs`, `src/features/admin/configuration.ts` legacy builders, exported pilot helpers, original setting/private policy snapshot and environment/sentinel/PID files, all four accepted migrations, historical reports, ignored previous build/test outputs and this task's verification artifacts. No cleanup/archive/deletion/environment consolidation is included. Source changes beyond the original proposal are limited to required test isolation, generated-type/lint output configuration and the asynchronous disabled gate identified by regression.

Prohibited actions not performed: Hosted access/dry run; actual Local cutover/config mutation; actual owner provisioning or approval; live AI or OpenRouter metadata/key-authentication requests; private environment edits; destructive resets/learner-evidence rewrites; dependency/lockfile changes; personal process stops; Git staging/commit/push/branch/history changes; deployment or Slice 04. Only disposable synthetic database operations and owned teardown were executed. No cleanup/deletion/consolidation was performed. **Exception to artifact preservation:** the two existing login PNGs were written as disclosed above. General documentation was read from official Supabase documentation, not from a Hosted project.

## 27 November gate record at the stop

| Key / exact executed command | Environment / outcome | Evidence |
| --- | --- | --- |
| `unit` / `npm test` | PGlite and injected transport: 157 passed, 0 failed/cancelled/skipped | `.compatibility-verification/reports/unit-1795806137905.log` |
| `offline` / `npm run eval:offline` | 40 software contracts passed, 0 failed; 0 human-reviewed labels | `.compatibility-verification/reports/offline-1795806186488.log` |
| `native` / `npm run test:concurrency` | Temporary PostgreSQL 17 cluster: 68 passed, 0 failed/cancelled/skipped | `.compatibility-verification/reports/native-1795806197303.log` |
| `roles` / `npm run test:database:local` | Generated Docker database: 1 passed, 0 failed/cancelled/skipped; zero lint findings, all release scripts pass | `.compatibility-verification/reports/roles-1795806449756.log` |
| `runtime` / `npm run test:runtime` | Generated Auth/API/browser stacks: clean full command, 48 passed, 0 failed/cancelled/skipped | `.compatibility-verification/reports/runtime-1795806490367.log` |
| `browser` / `node --experimental-strip-types scripts/audit-e2e-local.mjs` | 2 passed, no test skips; **artifact isolation gate failed** despite scenario success | `.compatibility-verification/reports/browser-1795807123281.log` |
| `lint` / `npm run lint` | **Not run**, stopped for artifact review | — |
| `typecheck` / `npm run typecheck` | Earlier exit 0 only; final check **not run** | Earlier log above |
| `build` / `npm run build` | **Not run**, stopped for artifact review | — |

At the 27 November stop, the final focused unit rerun was not run: the new application-flag precedence case, negative import/recovery assertions and locale-independent snapshot ordering were added after the last 157-test result. The application flag change was made during that successful full runtime run. These outstanding focused gates were subsequently executed on 28 November as recorded below; the earlier results above remain historical observations.

Final read-only Git checks: branch and HEAD remain the accepted baseline; all four original migration hashes still match; `git --no-optional-locks diff --check` reports no whitespace errors (only configured CRLF notices). Working tree contains 36 modified and 14 added source files, with no staging or tracked deletions. The two ignored screenshot writes are additional to that source inventory. A read-only untracked-file whitespace scan supplements Git's tracked-file check. No qualifying Next.js framework feedback issue was identified during the final feedback review; the screenshot-path error is in this harness, not the framework.

The resume plan recorded at the stop was to confine screenshots with `testInfo.outputPath`, execute the outstanding gates sequentially and preserve all failed logs. The owner authorized this on 28 November; implementation and resumed results follow. No Local/Hosted operations or automatic owner acceptance follow verification.

## 28 November resumed verification

Owner authorization explicitly accepts the regenerated login screenshots and permanent documentation of the original-content loss. It authorizes disposable verification, not actual Local/Hosted provisioning, cutover, live AI, cleanup, dependency changes, Git writes or deployment.

Resume preflight confirmed the same branch/HEAD and expected 50-file stopped source inventory, matching SHA-256 for all five migration files and both approved PNGs. Docker used its local named-pipe endpoint; only the original six containers were running, ports 3001/3002/3004 were free and no verification suite was active. `.next-compat-build` did not exist before this build. A private source fingerprint manifest was retained at `.compatibility-verification/resume-source-1795861721132469700.json`.

Changes in this resumption:

- `tests/e2e/slice.spec.ts` uses `testInfo.outputPath` for both screenshots. This is one additional modified source file; the original 36 modified / 14 added inventory becomes 37 modified / 14 added.
- `scripts/audit-e2e-local.mjs` creates a UUID/time-specific config/output directory for every invocation, preventing Playwright from reusing/deleting earlier evidence. Before/after manifests assert unchanged SHA-256, size and write timestamp for every preexisting `test-results` file. No screenshot content or historical evidence was regenerated in place.
- `scripts/verify-compatibility.mjs` creates command logs exclusively (`wx`), failing rather than overwriting a preexisting filename.
- The first lint invocation exited 0 with one unused-import warning in the previously adapted Admin runtime test. Removed that unused `randomUUID` import without changing behavior or assertions; the lint rerun has zero errors/warnings.
- Next build added the two expected `.next-compat-build` generated-type include paths to the already-modified `tsconfig.json`. Post-build typecheck passed. The application, migration and dependency code were not otherwise changed in this resumption.

All resumed commands use the same sanitized wrapper, generated targets and fake provider transport described above and execute sequentially. General Next build prints discovered `.env.local` as a filename; the installed dotenv-processing bypass is tested by the unit suite, and synthetic public URL/key values plus stripped provider/server credentials remain explicit in child environments. No private environment file was edited.

| Wrapper key / exact command | Result | Private evidence log |
| --- | --- | --- |
| `unit` / `npm test` | **158 passed; 0 failed, cancelled or skipped** | `.compatibility-verification/reports/unit-1795861688655.log` |
| `roles` / `npm run test:database:local` | **1 passed; 0 failed, cancelled or skipped**; zero strict schema-lint findings; all three final read-only release scripts pass | `.compatibility-verification/reports/roles-1795861774802.log` |
| `browser` / `node --experimental-strip-types scripts/audit-e2e-local.mjs` | **2 passed; 0 failed/skipped**; historical artifact assertion passes for **29 files** | `.compatibility-verification/reports/browser-1795861800153.log` |
| `lint` / `npm run lint` | Exit 0; first run had 0 errors / 1 warning, corrected | `.compatibility-verification/reports/lint-1795862236808.log` |
| `lint` / `npm run lint` | **Exit 0; zero errors/warnings** | `.compatibility-verification/reports/lint-1795862300004.log` |
| `typecheck` / `npm run typecheck` | **Exit 0** | `.compatibility-verification/reports/typecheck-1795862343210.log` |
| `build` / `npm run build` | **Exit 0**; compiled/prerendered successfully in new `.next-compat-build`; no production server started | `.compatibility-verification/reports/build-1795862373332.log` |
| `typecheck` / `npm run typecheck` | **Exit 0 after generated-type includes** | `.compatibility-verification/reports/typecheck-1795862434790.log` |
| `runtime` / `npm run test:runtime` | **48 passed; 0 failed, cancelled or skipped**; final full command with source frozen (684,964 ms) | `.compatibility-verification/reports/runtime-1795863064635.log` |
| `git --no-optional-locks diff --check` plus read-only untracked-source scan | **Exit 0; 14 untracked source files checked; zero whitespace findings; zero staged changes** | `.compatibility-verification/reports/diff-check-1795864223626534200.log` |

Browser artifacts are retained under `.compatibility-verification/browser-1795861818633-4c981eca-e06d-45c8-9fba-79807c79e110/`. Its `historical-before.json` and `historical-after.json` are identical for all 29 files. Both new PNGs are under its per-test `results` subdirectory. Their hashes happen to match the accepted regenerated login PNGs; they do not reconstruct or authenticate the lost original contents. All preexisting PNGs and old command/browser outputs remain untouched by this resumption.

The 40/40 offline contract result and 68/68 native concurrency result from 27 November are retained; the engine and compatibility migration are unchanged, so those suites were not repeated. The final full runtime command above passed with source frozen and replaces the earlier mid-edit run as the final runtime gate. The historical 46 passed / 2 failed full run and separate successful 10-check rerun remain distinct in the history above. Educational model quality and actual target release checks remain outside this software verification.

Final preservation/resource checks: all 29 historical `test-results` files still match their before manifest after all resumed gates, including the owner-approved PNG hashes. `.compatibility-verification/final-preservation-1795864173715060600.json` records the final evidence counts, source checks and five migration hashes. The 51-file source fingerprint audit found only the expected subsequent differences: this report, the unused test import and generated-type configuration. Package files, engine, accepted migrations and compatibility migration remain unchanged. A final read-only Docker inventory showed only the original six personal containers; no verification test process or listener on 3001/3002/3004 remained. Only task-created test resources underwent their normal verified teardown.

Final working tree: `master` at `8072e902c954f862331d200246c2f7d46d8de2ee`, 37 modified / 14 added source files, no tracked deletion or staged change. Git whitespace checks and a supplementary untracked-source scan are recorded below. The final Next.js feedback review identified no qualifying framework issue; no feedback submission was needed. No actual Local cutover, Hosted access, actual owner provisioning/approval, live AI, existing-artifact cleanup, dependency changes, Git staging/commit/push, deployment or Slice 04 work occurred during this resumption.

Owner review is the next gate. Review this report, the source inventory/diff and migration hash, then separately authorize any intended-target read-only verification or cutover/bootstrap work. Existing manual acceptance, backup/recovery, independent educational quality and actual-target prerequisites in the operator contract remain required; verification does not automatically authorize any of them.

## 28 November import validation fix and recovery readiness

The owner authorized the narrow NULL-validation fix, affected import/schema checks, a protected current backup of the original Local environment and one provider-disabled restoration rehearsal. No Local migration, configuration import, enablement or source-database mutation was authorized or performed.

### Current source and focused verification

`coach_private.import_local_v2` now checks `p_snapshot->>'policy_version' IS DISTINCT FROM '2'`, rejecting absent and JSON-null versions as well as incorrect versions. Reversing this single expression produces the exact prior migration hash above; no other migration content changed. Current SHA-256 for `20261127000100_slice03_hosted_configuration.sql`:

`F770A175A07310FFC78A35401EA2CF2CF7E48736214228417999D10B994F2A3F`

All four accepted migration hashes were rechecked and remain identical to the table above. Branch/HEAD remain `master` / `8072e902c954f862331d200246c2f7d46d8de2ee`. This task changes only the already-added migration, `tests/configuration.test.mjs` and this report. Inventory remains 37 modified / 14 added source files, with no staging or deletion. Relative to the earlier resumed source manifest, the only differences are these three files and the previously recorded runtime unused-import/generated-type changes. No engine, prompt, rubric, dependency or runtime behavior outside import validation changed.

| Exact command / operation | Environment and result |
| --- | --- |
| `node --experimental-strip-types --test --test-name-pattern=Local import tests/configuration.test.mjs` | Sanitized child environment, in-memory PGlite and synthetic fixtures: **8 passed, 0 failed/cancelled/skipped** (two top-level tests, including six subtests). Log: `.compatibility-verification/reports/import-focused-1795866120232.log`. |
| Native import checks within `node --experimental-strip-types .compatibility-verification/import-recovery-rehearsal.mjs` | Separate synthetic validation database in the single isolated recovery container: five negative cases rejected; version 2 imported with live/mock disabled. All five candidate migrations installed in order; existing actual-role/security fixture passed. Strict `plpgsql_check`: **0 findings**. Private results retained outside Git. |
| Read-only source preservation and Git checks | Original evidence/Auth/migration/catalog/configuration snapshots and private environment files unchanged; four accepted migrations unchanged. Final source fingerprint and whitespace checks retained in ignored verification output. |

Negative cases cover missing key, JSON null, versions 1 and 3, and an incorrect string. Every focused fixture rejection asserts SQLSTATE 23514, no configuration row, unchanged eleven-table evidence and unchanged legacy setting. Successful version-2 import preserves route, allowance, revision, known/unknown acknowledgment time, emergency state, pending work, accepted evidence and the separate historical reservation; it remains disabled. These focused checks supplement the retained 158-unit, 48-runtime, 68-native, 40-offline and two-browser results. No full suite, build, lint, typecheck, provider request or unrelated check was repeated. The historical 46/2 runtime result and separate successful ten-check rerun remain distinct.

### Current protected backup and restoration evidence

The fixed local Docker boundary positively reconfirmed the original project/container and port, PostgreSQL 17.11, original four migration registrations, configured Auth owner and exact legacy dynamic v2 policy. No compatibility store or migration is installed there. No unexpired generation claim was present at capture; no personal application process or disable control was changed.

`node --experimental-strip-types .compatibility-verification/import-recovery-operator.mjs` exported a full custom-format database backup using an exported REPEATABLE READ, READ ONLY snapshot, plus global roles. Private manifests cover every Auth base table, all eleven evidence tables, migration history, policy definition, legacy settings, ownership, grants, constraints and RLS. Global roles were exported separately under read-only settings; no role change occurred. Recovery material also includes original container/runtime metadata, protected copies of existing private configuration/control files and the accepted HEAD source archive. Earlier export attempts failed on a catalog-column reference and a connection-string syntax error; neither completed backup was misrepresented, and both protected diagnostic attempts remain retained.

The backup is outside the repository in the owner's private LocalAppData recovery store. NTFS inheritance is disabled; only the current Windows user and SYSTEM have access. File checksums, ZIP checksum, DPAPI CurrentUser encryption/decryption round trip and every extracted file checksum were verified. Owner-only staging/extracted copies are retained alongside the encrypted package; they are not separately encrypted by this procedure. Actual paths, hashes, owner identifiers, route values, role password hashes and private contents remain in the protected evidence, except for the disclosure below. DPAPI recovery depends on the Windows account/profile key; off-machine portability/key custody has not been demonstrated.

The rehearsal used the exact installed database image, one task-created container/volume, `--network none`, no published ports, a Unix socket only, no application/Auth services or provider keys, and disabled scheduled jobs. It restored global roles and the database from the checksum-verified decrypted package. Only the duplicate bootstrap `CREATE ROLE` was omitted from rehearsal input; all its ALTERs were retained and the original dump was unchanged. All eleven evidence tables, all Auth tables, migration history, policy/settings, ownership/RLS/privileges and role attributes/password hashes matched. Synthetic schema/import checks used a separate database in that same target. The restored evidence still matched afterward. Only the verified task-created container and volume underwent normal teardown; both are confirmed absent.

A final READ ONLY comparison under the same source role confirmed the original Local evidence, Auth, migration registry, policy, settings, ownership/RLS/privileges and private environment files still match the captured backup. No actual Local database mutation occurred.

**Private-metadata disclosure:** an initial post-backup comparison ran under a different role, causing schema-qualified versus unqualified catalog display differences. An uncaught assertion printed private catalog/policy/configuration metadata into tool output. This violated the requested private-diagnostic boundary; it cannot be withdrawn from this chat. The subsequent comparison used the backup role and protected failure handling and passed. The backup itself remained owner-only protected. Owner review of this disclosure is required; no deletion or speculative security/configuration change was performed.

### Remaining transition prerequisites and recovery limits

1. Owner review and explicit approval of this amended candidate/hash, backup evidence and diagnostic disclosure, followed by separate authorization for the actual Local maintenance window. Maintenance 01 must preserve the 51-file candidate, four immutable migrations, adapters/legacy helpers, historical reports/screenshots, ignored verification scripts/output, private environments and all recovery attempts/material. No cleanup or conflicting edits were performed.
2. At the authorized window, quiesce the owner's process/generation using the existing controls; preserve every disable/latch state and allow bounded claims to finish or expire. Privately revalidate owner/target, policy, legacy setting, migrations and evidence against the backup. Refresh and rehearse recovery if source state or required recovery material changed; this backup does not prove a later state recoverable.
3. Save a fresh private v2 import snapshot and consistent original-column before snapshots for all eleven tables. Apply only the pending compatibility migration through the reviewed Local migration/registry procedure. Recheck its hash and all four immutable hashes immediately before execution.
4. Under separate operator authority, import the privately verified version-2 snapshot into the explicit immutable Local binding. Do not invent unknown acknowledgment timestamps or clear existing disable controls. Check evidence before/after, configuration integrity, privileges/RLS, registry and retirement of the active v2 authority. Import must leave live approval false and mock disabled; retain the inactive old setting and recovery materials.
5. Configure the exact Local target privately only under that later authorization, with target application enablement off and existing sentinels preserved. Perform authenticated disabled-state preflight and manual learner/Admin acceptance. Free-policy approval, live enablement, bounded real-generation testing and educational quality remain separate approvals/gates. No Hosted operation follows automatically.

Failed atomic migration/import rolls back its transaction; a completed migration with failed import leaves the new store empty/disabled. Stop and preserve evidence. Never restore an active v2 policy alongside v3. Returning to v2 requires a separately reviewed coherent source/database recovery procedure using the verified pre-upgrade backup and preserved controls. This rehearsal proves backup integrity in an isolated PostgreSQL target; it does not prove a whole Supabase stack restart, external credential portability, post-transition-write reconciliation or actual owner-target application acceptance. No automatic destructive restore or evidence overwrite is authorized.

No actual Local cutover/import/approval, Hosted access, live AI, private environment edit, dependency change, existing-artifact cleanup, Git staging/commit/push, deployment or Slice 04 work occurred. The diagnostic disclosure above is the explicit exception to the requested private-output restriction. Stop for owner review before any transition.

## Changed-file inventory

All paths are relative to `C:/Freelance/english-vocabulary-habit`. No source file was deleted. Retained artifacts are listed above.

37 modified files (including the additional e2e spec changed during resumption):

- `.env.example`
- `.gitignore`
- `docs/Admin_AI_Configuration.md`
- `docs/Real_AI_Local_Pilot.md`
- `docs/Supabase_Migrations.md`
- `docs/Vertical_Slice_03_Release_Plan.md`
- `eslint.config.mjs`
- `next.config.ts`
- `scripts/audit-e2e-local.mjs`
- `scripts/coach-local.mjs`
- `scripts/pilot-local.mjs`
- `src/features/admin/actions.ts`
- `src/features/admin/authorization.ts`
- `src/features/admin/panel.tsx`
- `src/features/admin/store.ts`
- `src/features/coach/contracts.ts`
- `src/features/coach/openrouter-provider.ts`
- `src/features/coach/pilot-runtime.ts`
- `src/features/coach/repository.ts`
- `src/features/coach/service.ts`
- `tests/admin.test.mjs`
- `tests/coach.test.mjs`
- `tests/concurrency/postgres.test.mjs`
- `tests/day0-service.test.mjs`
- `tests/e2e/slice.spec.ts`
- `tests/fixtures/coach-local.sql`
- `tests/helpers/admin-contract.mjs`
- `tests/helpers/coach.mjs`
- `tests/helpers/database.mjs`
- `tests/helpers/disposable-coach-stack.mjs`
- `tests/local/coach.test.mjs`
- `tests/runtime/admin.test.mjs`
- `tests/runtime/coach.test.mjs`
- `tests/runtime/dashboard.test.mjs`
- `tests/runtime/day7.test.mjs`
- `tests/runtime/learning.test.mjs`
- `tsconfig.json`

14 added files:

- `docs/Slice_03_Hosted_Compatibility.md`
- `docs/Slice_03_Hosted_Compatibility_Verification.md`
- `scripts/coach-application.mjs`
- `scripts/coach-hosted-local.mjs`
- `scripts/verify-compatibility.mjs`
- `src/lib/supabase/coach-target-config.ts`
- `src/lib/supabase/coach-target.ts`
- `supabase/migrations/20261127000100_slice03_hosted_configuration.sql`
- `supabase/verification/slice03_coach_snapshot.sql`
- `supabase/verification/slice03_legacy_snapshot.sql`
- `supabase/verification/slice03_release_checks.sql`
- `tests/coach-target.test.mjs`
- `tests/configuration.test.mjs`
- `tests/helpers/test-environment.mjs`
