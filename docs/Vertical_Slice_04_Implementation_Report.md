# Slice 04 — Progress & Analytics implementation and verification

Date: 3 December 2026. Status: implemented; release and owner acceptance pending. No implementation staging, commit, push, Hosted mutation, real activation/adoption, data cleanup, AI generation or Slice 05 work performed.

## Baseline and inspected authority

- Initial working tree clean, branch `master`, HEAD and `origin/master` `e82329d9065c67694b1922798f5cd35bddb11a86`. HEAD contains only the 111-line approved kickoff addition. A later read-only `git ls-remote origin refs/heads/master` independently returned the same hash (initial sandbox DNS failure; authorized retry exit 0).
- Read the approved kickoff, MVP, routine, Slice 03 decisions, setup/compatibility guidance, repository instructions, relevant installed Next.js guides and actual source/tests/migrations. The owner supplied the canonical Project State and Slice 03 retrospective during inspection; both remain owner-added, untracked inputs. Their historical authorization statements are superseded by this task. No separate Working Agreement file was supplied; its incorporation is documented in State/kickoff and the explicit task governs the work.
- Inspected all five existing migration contracts, authenticated Supabase access, completion/timer predicates, generated-stack test wrapper, managed startup, sanitized test environment and output configuration. Actual SQL was executed on synthetic PGlite, native PostgreSQL and a generated Supabase stack. This is not an inspection of the current Hosted database/catalog or its private records.

## Implemented behavior and material findings

- `/progress` is authenticated and owner-scoped, with loading/error states, navigation, responsive metric cards, daily/weekly quantities, calendars, streak, separate Day 0 indicators, separate +1/+7 retention, +7 production, completed/late/outstanding/overdue milestone counts and separate completed-session active-time averages.
- Before a genuine start it explicitly says **Development Preview** and presents available records. Pilot consistency/report remain unavailable. One deterministic calculator serves preview, pilot and ongoing views; no technical/genuine classification store or developer mode exists.
- Saved `words` already require meaning, example and first sentence and have a per-owner normalized-word uniqueness constraint. Coverage therefore counts saved unique records, including incomplete sessions; completion gates are unchanged.
- Milestones/remedials are separate obligation rows. One official `(word_id, scheduled_date)` attempt may satisfy coinciding obligations. Production, reveal and feedback are singleton-or-absent relations keyed by attempt ID. Workflows have one optional accepted evaluation pointer. Flat, text-free, explicitly owner-filtered, paginated queries avoid embedded object/array ambiguity and duplicate joins.
- Review completion preserves the existing reveal + acknowledgment + required-production predicate. Correct first recalls enter retention only for completed eligible milestones; Day 0, remedial-only and extra retrieval never enter those denominators. Unchecked recalls, missing production, submitted/unscored, accepted score zero, mock assessments, late completion and outstanding obligations remain distinct.
- Accepted evaluation pointers and actual `finished_at` determine first scores as of cutoff. Mixed/unknown provider/model and prompt/rubric/schema provenance are displayed; no attribution to today's configuration, regrading or annotation-based exclusion. Mock assessments are separately counted and excluded from official AI indicators. Software tests do not establish educational accuracy.
- Timers use persisted interval sums, excluding gaps and incomplete sessions. Historical unrecorded study time is not reconstructed. Qualifying MVD activity reproduces the existing full evidence predicate; Finish and partial MVD predicates confer no extra award. Dated learner choices/reveals, checked retrieval and dated word saves support activity across midnight without changing original session/word dates.
- Historical word saves have no immutable actual-action timezone/date. Their learning dates remain coverage evidence; unknown actual activity dates are never inferred. The calendar explicitly discloses this limitation and reflects available dated evidence. New dated-save wrappers capture server-derived action dates for future saves while retaining legacy pre-release save compatibility. Unknown activity evidence cannot establish a failed consistency guideline when the known date count is below 12.

### Four additional owner-approved rules

1. Streak runs through today if active, otherwise yesterday, and resets after a full missed local date. Unit cases cover both anchors, reset and month/year boundaries.
2. Pilot activation pins a validated IANA reporting timezone, start date, inclusive end date `start + 13` and exclusive next-midnight cutoff. Database/DST cases cover calendar rather than fixed-hour arithmetic. Duplicate/concurrent starts cannot replace that window.
3. Pilot time includes full saved intervals only for sessions created within the pilot and completed before cutoff. Later-completed sessions enter ongoing averages when eligible; independent pre-cutoff evidence keeps its own eligibility. Hand-calculated tests cover these cases.
4. Activation is disabled by default in the existing protected installation configuration. Its new `pilot_activation_enabled` flag is enforced by the database RPC, including direct callers; there is no new Admin screen or operational configuration file. **Do not enable it now.** Enablement requires separate approval after Slices 04/05 and the verified clean-data transition.

### Pilot, evaluation and plans

- Added one owner-row pilot record containing the immutable original window/target and one final plan decision with previous/new quantities, decision date/timezone and next-local-day effective date. No duplicate report snapshots, scheduler or new dependency.
- A fixed report is derived from original timestamps through the pinned cutoff. Ongoing progress is separate and continues afterward. Review schedules remain unchanged.
- Recommendation gives uncertainty precedence, uses the approved numerical guidelines and explicit manageable-time/evidence judgments, shows sample sizes and cautions about small/late samples, and invents no minimum sample threshold.
- Adopt and Stay at 2 persist explicitly; identical retries preserve the original decision/effective date, conflicts reject. Review Results navigates to the report without writing. Adoption requires affirmative owner judgments and the server recomputes its recommendation from the fixed report.
- Session plan values become immutable snapshots. New learning sessions use the effective plan; existing drafts/history keep their earlier quantities. Dashboard, editor, history and learning summary display the recorded/effective plan instead of hard-coded two-word claims.
- Mutation controls wait for browser readiness as existing session controls do, avoiding enabled pre-hydration controls. An intermittent browser start failure was retained; its exact root cause was not independently established.

## Migration and release impact

New additive migration: `supabase/migrations/20261203000100_slice04_progress.sql`.

It adds the protected activation flag, owner-scoped `learning_pilots`, narrow lifecycle RPCs, immutable session-plan enforcement, optional actual word-action dates and dated-save wrappers. It broadens the session planned-quantity check to 2/3. All five applied migrations are unchanged; existing words, schedules, first recalls, accepted results and session history are not rewritten/backfilled. Added read-only operator checks: `supabase/verification/slice04_release_checks.sql`.

New persistence is required because the existing schema has no genuine pilot or plan-decision storage and constrains every session plan to two. The read-only preview handles confirmed missing-relation errors before release; other read failures surface an error, not fabricated empty results. Dated-save actions fall back to the accepted legacy RPC only for a missing RPC, never after an executed/uncertain write.

## Exact changed files

Application:

```text
src/app/actions.ts
src/app/globals.css
src/app/page.tsx
src/app/progress/loading.tsx
src/app/progress/page.tsx
src/components/session-editor.tsx
src/components/session-history.tsx
src/components/shell.tsx
src/features/learning/actions.ts
src/features/learning/summary.tsx
src/features/progress/actions.ts
src/features/progress/calculate.ts
src/features/progress/contracts.ts
src/features/progress/controls.tsx
src/features/progress/plan-numbers.tsx
src/features/progress/quantities.tsx
src/features/progress/repository.ts
src/features/progress/summary.tsx
src/proxy.ts
```

Persistence, tests, harness and report:

```text
supabase/migrations/20261203000100_slice04_progress.sql
supabase/verification/slice04_release_checks.sql
scripts/audit-e2e-local.mjs
tests/concurrency/postgres.test.mjs
tests/e2e/progress.spec.ts
tests/helpers/database.mjs
tests/helpers/disposable-coach-stack.mjs
tests/helpers/isolated-source.mjs
tests/helpers/progress-fixtures.mjs
tests/progress-database.test.mjs
tests/progress.test.mjs
docs/Vertical_Slice_04_Implementation_Report.md
```

Owner-supplied, unedited inputs also present in the working tree: `docs/English_Vocabulary_Habit_Project_State.md` and `docs/Vertical_Slice_03_Retrospective_and_Lessons_Learned.md`. The approved kickoff was not rewritten.

## Verification commands and evidence

All synthetic writes used generated targets. The original Local archive, Hosted database and real application on port 3000 were excluded. Test children use `testEnvironment()`, suppress dotenv merging and remove real database/provider/management credentials. Fake provider contracts and synthetic SQL grades make no AI/provider calls. Browser fixtures use generated Auth and a generated local target; the wrapper refuses port reuse and runs its own port 3004 server. Direct default Playwright remains fail-closed.

Next runtime/build commands run in new ignored source copies with their own generated directories and node_modules junctions. No everyday environment, managed launcher, existing Next output or original generated declaration was intentionally rewritten. Logs/screenshots use exclusive/new paths. Existing `test-results` contents compared equal before/after browser runs (zero files currently in that historical location; not a universal comparison of all private archives).

| Executed command | Exit/results | Evidence |
| --- | --- | --- |
| `node --experimental-strip-types scripts/verify-compatibility.mjs unit` | Final executed run: 0; 225 passed, 0 failed/cancelled/skipped | `.compatibility-verification/reports/unit-1796332112337.log` |
| `node --experimental-strip-types --test --test-name-pattern='Windows custody adapter' tests/hosted-startup.test.mjs` | 0; 1 passed, 0 failed/skipped, synthetic owner-context retry | Tool execution; full final suite also passed this check |
| `node --experimental-strip-types scripts/verify-compatibility.mjs native` | 0; 70 passed, 0 failed/cancelled/skipped | `.compatibility-verification/reports/native-1796331197041.log` |
| `node --experimental-strip-types .compatibility-verification/slice04-verify-6fde34.mjs` | 0; final focused contracts, lint, TypeScript and build all passed | `.compatibility-verification/slice04-quality-1796332989042-6057a74a-66b2-452f-ace8-f8f7ee0eddd3/` |
| Its exact focused child: `node --experimental-strip-types --test tests/progress.test.mjs tests/progress-database.test.mjs` | 0; 23 passed, 0 failed/cancelled/skipped on final application source | Unique `unit.log` |
| Its exact static children: `node node_modules/eslint/bin/eslint.js`; `node node_modules/typescript/bin/tsc --noEmit --incremental false` | 0/0 on final application source; zero lint findings and TypeScript errors | Unique `lint.log`, `typecheck.log` |
| Its exact build child: `node node_modules/next/dist/bin/next build` (isolated copy) | 0 on final application source; compiled/type-checked, 10/10 pages | Unique `build.log` |
| `node --experimental-strip-types scripts/audit-e2e-local.mjs --progress` | 0; final 4 passed, 0 failed/skipped, including readiness, duplicate timezone rejection and closed history | `.compatibility-verification/browser-1796332630809-ef2603e8-0879-41f4-bfa6-c128e1687cc1/` |
| `node --experimental-strip-types scripts/audit-e2e-local.mjs` | 0; inherited browser suite 2 passed, 0 failed/skipped (save, pause/recovery, unfinished closure/history and sign-out); despite its historical test name, the learner is synthetic | `.compatibility-verification/browser-1796332861408-ef99440e-e625-481d-9b4a-c2dea75d48d4/browser.log` |
| Wrapper's generated-target `supabase db lint --schema public,coach_private --fail-on warning --workdir <generated-root>` | 0, zero findings on generated local target | Wrapper assertion; final wrapper also retains `schema-lint.json` |
| `git diff --exit-code HEAD -- supabase/migrations/20261114000100_vertical_slice_01.sql supabase/migrations/20261114000200_vertical_slice_02.sql supabase/migrations/20261120000100_vertical_slice_03_persistence.sql supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql supabase/migrations/20261127000100_slice03_hosted_configuration.sql` | 0; all five unchanged | Read-only tool execution |
| `git diff --check` | 0; no whitespace errors | Tool execution; CRLF advisory notices only |
| `git ls-remote origin refs/heads/master` | Initial DNS failure 1, retry 0 with expected hash | Read-only tool execution |

The full 225-test run preceded the final small rendering/readiness and recommendation-uncertainty changes; the final 23-test focused run, 4-test Progress browser run and 2-test inherited browser run cover the affected final behavior. Counts overlap and must not be added as unique tests.

The native run newly exercised concurrent pilot starts and conflicting plan decisions. It preceded the final additional affirmative-judgment check/UI changes; later PGlite/unit tests cover that negative guard. No change to its locking algorithm followed. Applicable existing Coach, review, learning, Admin, target and transport contracts ran in the full unit suite. Earlier Slice 03 educational-quality, recovery and manual acceptance evidence is retained only within its documented scope, not relabeled as newly executed.

Intermediate failures were preserved: restricted DPAPI fixture (unchanged owner-context retry passed); one overly broad new projection assertion; one preservation fixture incorrectly reading the protected raw ledger (changed to the safe result view); lint rejected JSX inside a try block (render moved outside); disposable startup needed Docker/CLI access; new fixture needed atomic accepted-score linkage and correct CLI lint-envelope handling; historical synthetic word/obligation timestamps initially fell after cutoff and were correctly excluded. One later intermittent activation click failed and caused the subsequent duplicate-start test to fail; client-readiness handling was added and the final outcome is recorded below. No security/transport guard was relaxed.

## Twelve kickoff acceptance criteria

Statuses below refer to software verification, **not owner Hosted release acceptance**. Eleven criteria passed; criterion 7 remains partial for inherently missing historical activity dates, with future attribution and truthful disclosure verified.

| # | Status | Actual evidence and limits |
| --- | --- | --- |
| 1 | Passed | Preview/missing-schema contract, empty N/A cases, authenticated preview/reload browser path; no auto activation/classification infrastructure. Real Hosted preview owner acceptance pending. |
| 2 | Passed | SQL persistence, 14 dates/DST, duplicate and native concurrent-start rejection; browser explicit start/reload and zero activity award. Client-readiness refresh passed 4/4. |
| 3 | Passed | Unique incomplete-session coverage fixture; separate planned/selected/actual; original completion contracts retained. |
| 4 | Passed | Independently counted +1/+7 fixtures; incomplete gates, shared/remedial/extra exclusion and duplicate projections. |
| 5 | Passed | Score 0/1/2, missing/unscored/mock, accepted pointers, mixed/unknown provenance and late assessments; no AI/regrade. |
| 6 | Passed | Hand-counted due/late/outstanding/future cases, unique obligations and ongoing versus fixed browser indicators. |
| 7 | Partial: historical dates; new logic passed | Actual dated events, cross-midnight choices/checks, multiple sessions/date, MVD full predicates, non-events and unknown-date disclosure. Unknown historical word-action dates cannot be recovered. |
| 8 | Passed | Hand-calculated pause gaps and separate completed-session averages; starts before pilot and completion after cutoff excluded from pilot time; ongoing includes later eligible completion. |
| 9 | Passed | Repeated fixed calculation after later timestamps; future schedules remain original; browser fixture shows fixed and ongoing review denominators separately. |
| 10 | Passed | Threshold/uncertainty/time judgment cases; SQL Stay/Adopt, next-day defaults, immutable history and native conflicts; browser choices/reload/current versus effective plan. |
| 11 | Passed | Actual SQL RLS/grants and authenticated REST/browser owner/anonymous rejection; only owner-derived RPC mutations. No private learner data in fixtures/report. |
| 12 | Passed | Responsive signed-in journey and effective-plan Dashboard/editor/history; relevant existing unit contracts. Inherited save/recovery browser refresh passed 2/2 on a fresh generated target. |

## Owner acceptance and release preparation

1. Read-only preview can be accepted before schema release: use the existing managed app at `http://localhost:3000`, sign in normally, open **My Progress**, reload, inspect Development Preview, recorded coverage and denominators, Day 0 separation, late/outstanding reviews, interval averages and disclosed historical date gaps. Start must remain unavailable. Do not create synthetic Hosted work or request AI to populate metrics.
2. Review the disposable screenshots and automated pilot/adoption evidence instead of activating a real pilot. Owner acceptance of those software results is still required.
3. Before any Hosted migration: obtain separate release authorization; verify actual target, migration history, TLS/operator permissions, unchanged migration bytes, private read-only baseline/counts, existing protected recovery evidence and its accepted limits, and a reviewed migration dry run. These Hosted preflight/release operations were not executed here.
4. Apply only the new version under that separate authorization. Run the read-only release checks, compare preserved evidence/counts and validate Auth/RLS plus affected preview/save/session journeys. Do not backfill unknown dates, provision/repair an owner, reset storage, enable AI or alter existing review schedules.
5. Keep `pilot_activation_enabled=false`. Real enablement/start must await Slices 04/05 completion and separately authorized/verified clean-data transition. No real pilot/adoption acceptance is requested now.

## Artifacts, Git and lifecycle gates

Keep new source/tests/migration/report for review. Retain final synthetic logs/screenshots and preservation evidence; private/encrypted fixtures and build copies remain ignored. Only the existing harnesses' generated disposable-target teardown occurred; no existing-data/artifact cleanup or archive relocation was performed.

Cleanup candidates, requiring separate approval (paths are relative to the repository):

| Exact path(s) | Classification and recommended disposition | Preservation/risk |
| --- | --- | --- |
| `.compatibility-verification/browser-1796331548894-1c44b5fc-3719-4b12-82be-79bc03ef027c`; `.compatibility-verification/browser-1796332406873-d943d4dd-dc35-414e-b1e8-b3c655da7e65` | Historical failed-run evidence: keep error contexts/logs and manifests | Do not erase the fixture/cutoff and intermittent-interaction failure history |
| `.compatibility-verification/browser-1796331748738-07dd4a36-2396-4a8f-a533-5768388882ef`; `.compatibility-verification/browser-1796332238431-2ab33039-2042-4b65-9972-9429141a35a0` | Reusable/intermediate passing evidence: keep until acceptance; copied `app` subdirectories are regenerable | Preserve screenshot/log/manifests before any approved source-copy removal |
| `.compatibility-verification/browser-1796332630809-ef2603e8-0879-41f4-bfa6-c128e1687cc1` | Final focused browser/schema evidence: retain `browser.log`, `schema-lint.json`, screenshots and preservation manifests | Its copied `app` is a cleanup candidate only after acceptance; node_modules is a junction, never a deletion target |
| `.compatibility-verification/slice04-quality-1796331380768-56ee485f-1eab-4332-a8b9-206df6398e2f`; `.compatibility-verification/slice04-quality-1796331420414-0c70a0a6-96d9-4a1b-a786-839f08a609d8`; `.compatibility-verification/slice04-quality-1796331952155-115a7b71-f466-4436-836f-68eae8389750` | Partial/intermediate build-source copies are regenerable; keep completed logs as historical evidence | Inspect junctions and exact resolved paths before approved removal; do not traverse into real dependencies |
| `.compatibility-verification/credentials-62a8f65e-fc4c-47df-926c-09304b15e653`; `.compatibility-verification/credentials-731b94bf-18bd-4ded-9e8e-49c977ed4ea4`; `.compatibility-verification/credentials-dec4f5b9-1539-40b5-b119-65226140c5b6`; `.compatibility-verification/credentials-0db66fb1-d223-45cc-8427-79e6d8f1e95b` | Private synthetic DPAPI fixtures: keep ignored pending owner cleanup approval | Generated fixture credentials only; still preserve owner-only handling and do not commit them |
| `.compatibility-verification/reports/unit-1796330934485.log`; `.compatibility-verification/reports/unit-1796332018685.log`; `.compatibility-verification/reports/unit-1796332112337.log`; `.compatibility-verification/reports/lint-1796331220448.log`; `.compatibility-verification/reports/native-1796331197041.log` | Required historical/final verification evidence: retain | Do not remove the entire reports directory, which also contains earlier evidence |
| `.compatibility-verification/slice04-verify-6fde34.mjs` | Temporary verification runner: regenerable; retain until results accepted | Not an operational config or tracked dependency |

Also retain final baseline browser evidence `.compatibility-verification/browser-1796332861408-ef99440e-e625-481d-9b4a-c2dea75d48d4/` and final quality logs `.compatibility-verification/slice04-quality-1796332989042-6057a74a-66b2-452f-ace8-f8f7ee0eddd3/`; their copied `app` directories are regenerable cleanup candidates after owner acceptance.

Original environments, credential custody, stop controls, `.next-hosted-local`, historical outputs, earlier evidence and the protected original Local archive are **not cleanup candidates**. New run paths are recorded above. No deletion/relocation authorization is implied.

| Lifecycle step | Status / reason |
| --- | --- |
| 1 Requirements/planning | Done, including the four explicit follow-up approvals |
| 2 Kickoff/approval/documentation Git | Done at verified baseline |
| 3 Repository inspection | Done; live Hosted catalog preflight remains a release step |
| 4 Migration development | Done; additive file only |
| 5 Feature implementation | Done |
| 6 Automated test development | Done |
| 7 Disposable DB validation | Done: fresh/upgrade, preservation, role/RLS, native races and strict lint |
| 8 Automated execution | Done within the stated software scopes; historical-date limitation disclosed |
| 9 Build/code quality | Done: final lint/TypeScript/build/whitespace and limited sensitive-pattern review passed |
| 10 Implementation report | Done |
| 11 Owner manual acceptance | Pending |
| 12 Implementation Git checkpoint | Pending separate authorization; nothing staged |
| 13 Hosted release | Pending separate preflight/application authorization |
| 14 Post-release verification | Pending release |
| 15 Canonical State/handoff | Pending owner-reviewed handoff; supplied State not silently rewritten |
| 16 Safe cleanup/final verification | Inventory prepared; cleanup/closure approval pending |

Formal educational-quality validation, public deployment, production-readiness expansion and Slice 05 are not run/out of scope. No claim of Hosted release acceptance follows from these software results.

## Final disposition

- Final Git inspection: `master`, unchanged HEAD `e82329d9065c67694b1922798f5cd35bddb11a86`; index empty; 13 modified tracked files and 20 untracked files (18 task deliverables plus two owner-supplied inputs). No staged changes, commit or push.
- A limited sensitive-pattern scan of all 31 task files found zero matching private-key/API-secret/JWT patterns; code whitespace scan found zero issues. This is not an exhaustive security assurance. Root `next-env.d.ts` retains its pre-task modification time; runtime/build operations used the new source copies.
- Final software outcomes: full unit/database 225/225; final focused 23/23; native/concurrency 70/70; Progress browser 4/4; inherited browser 2/2; strict schema lint zero findings; final ESLint, TypeScript, production build and whitespace checks exit 0. Preserve the candidate-scope qualifications above; do not sum overlapping counts.
- All selected final checks passed; this does not establish absence of every possible defect. The intermittent start failure's cause was not independently isolated; client-readiness handling was added and the subsequent focused browser run passed. Historical actual word-action dates remain unavailable where never stored. Hosted preview acceptance, release preflight/application, post-release verification, Git approval, protected evidence disposition and closure remain owner gates.
- Next.js feedback instructions were requested once and obtained on the mandated network retry after the initial failure. Reporting pass evaluated the transient aborted-request diagnostics from a failed browser run; no isolated framework reproduction or qualifying issue beyond routine application/test debugging was established. No report form was opened or feedback submitted.
- Owner handoff: review this report, perform read-only preview acceptance, then authorize the applicable Git/release steps separately. Forward the accepted English checkpoint to Chat 00; canonical State and closure remain pending. Do not activate the genuine pilot, adopt a real plan, delete development evidence or commence Slice 05 under this task.

## 4 December 2026 — final integrated verification and cleanup readiness addendum

**Verdict: READY WITH CONDITIONS.** This dated addendum records the final combined candidate and supersedes only the affected earlier pending-acceptance and adoption-enforcement statements. The owner has accepted the historical activity-date limitation, Progress UI correction and D06 correction. Earlier execution results remain historical; neither the approved kickoff nor the owner-supplied canonical State/retrospective was rewritten.

### D06 clarification and integrated source review

The numerical thresholds are **advisory recommendation guidelines**. The owner retains the final decision to adopt three words per learning day even when a numerical guideline is unmet. Recommendations, sample sizes, uncertainty and historical-evidence disclosures remain visible. Explicit affirmative judgments about manageable time and sufficient evidence, a completed owned pilot, explicit submission, next-local-day effectiveness and immutable decision history still apply. No numerical metric calculation was added to SQL.

The preceding correction changed `src/features/progress/actions.ts`, `src/features/progress/controls.tsx` and added `tests/progress-adoption.test.mjs`. The action no longer loads/recomputes metrics to veto adoption; the button no longer depends on `recommendation === "consider3"`. Both retain affirmative-judgment guards. The database RPC already matched this contract and was unchanged. Its owner/cutoff checks, row lock, identical-retry behavior, conflict rejection and effective date remain authoritative.

Current `controls.tsx` differs from the accepted UI verification copy only in the advisory explanation and adoption-button condition. The prefixed stylesheet, layout, expandable content, disabled start appearance, hydration/pending guards and saved-decision rendering remain intact. Current calculator and evidence repository bytes match the original verified source copy. Pagination, owner filters, N/A denominators, accepted-score pointers, cutoff and historical-date rules are unchanged. Source review found only intended plan displays, dated-save fallback and Progress routing in existing application integrations; no Coach engine, review predicate, target/credential boundary, dependency, environment or operational configuration changes.

### Newly executed verification

Final quality evidence: `.compatibility-verification/slice04-final-1796405889339-add27b01-c733-4a83-96a1-6ffd3159a66b/`. Exact child argument arrays and working directories are in `commands.json`; `outcomes.json` and individual logs record exits. Tests/build used sanitized child environments, suppressed dotenv merging, fake loopback build configuration and new ignored source copies. The everyday application, port 3000, managed launcher and `.next-hosted-local` were excluded. No Hosted access or original Local archive access occurred.

| Exact command / check | Exit and result |
| --- | --- |
| `node --experimental-strip-types .compatibility-verification/slice04-final-1796405889339-add27b01-c733-4a83-96a1-6ffd3159a66b/quality.mjs` | Final exit 0; orchestrated the following four checks |
| `node --experimental-strip-types --test tests/progress.test.mjs tests/progress-adoption.test.mjs` | 0; **20 passed, 0 failed/cancelled/skipped** |
| `node node_modules/eslint/bin/eslint.js <33 explicitly enumerated candidate TS/TSX/MJS files>` | 0; exact file arguments retained in `commands.json`; zero findings |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false` | 0; zero errors |
| `node <repository>/node_modules/next/dist/bin/next build` in the new `quality-work-dc52e813-7785-463e-a20b-cad879c5264d/app` copy | 0; **10/10 pages**, including `/progress`; output confined to that copy's `.next-compat-build` |
| `node --experimental-strip-types scripts/audit-e2e-local.mjs --progress` | 0; **4 passed, 0 failed/skipped** on a newly generated local Supabase/Auth target, separate port 3004, server reuse false |
| Wrapper's `supabase db lint --schema public,coach_private --fail-on warning --workdir <generated-target>` | 0; **zero findings**, generated target only |
| `node --experimental-strip-types scripts/verify-progress-ui.mjs .compatibility-verification/progress-ui-20261203T215506Z-9174dc7c` | 0; **7 passed, 0 failed/skipped**; intrinsic scoped lint and TypeScript children also exit 0 |

Authenticated evidence is retained in `.compatibility-verification/browser-1796406106792-5b2437a9-7c56-4e68-a176-8404a4862e86/`. The ended-pilot fixture deliberately has an accepted synthetic production score of zero: the UI still recommends staying at two, yet explicit adoption succeeds after both affirmative judgments. Tests also confirm disabled adoption for missing/negative judgments, anonymous rejection, owner isolation, operationally disabled direct start, duplicate start rejection, exact decision retry without changed history, conflicting-choice rejection, next-day effective date, today's unchanged default and previously effective three-word session defaults/history. No provider was called. Only the existing harness's newly created disposable stack underwent routine teardown; no retained artifact cleanup was executed.

Final UI evidence is `.compatibility-verification/progress-ui-20261203T215506Z-9174dc7c/checks-1796406232308-aace8ce9-d001-48dd-a675-959c84003f15/`. Checks cover 1440/768/390/320 px, computed seven-column calendar, expanded-table overflow/alignment, unchanged values/denominators/disclosures, empty N/A states and final controls with advisory recommendations. Desktop and mobile captures were also visually inspected. Browser transport allows local GET/HEAD only; no pilot/plan action or database write occurs in this static UI harness.

The first quality-run attempt stopped before tests at a sandbox-denied junction creation. The owner-context retry used a fresh source-copy directory and passed; the incomplete copy was retained. This was a filesystem permission issue, not an application defect. No new framework issue requiring Next.js feedback was identified.

Reusable historical evidence remains the implementation report's 225-test unit/database run, 70-test native/concurrency run, final 23-test focused run and inherited two-test session browser run, within their recorded source/timing limits. They were not rerun or relabeled as final combined executions. Final browser tests and the unchanged migration/locking source support proportional reuse. No new educational-quality assurance is claimed.

### Migration and Hosted readiness reconciliation

The candidate SHA-256 remains `0B982C55BDE999D8B4949987D25BB6D065CC95D491ED8BA6707EF3613F213E4F`. All six migration files match task-start fingerprints; the five earlier files also match HEAD. Package files, lockfile, Next/Supabase configuration and repository instructions match HEAD. No application source change was needed during this final verification.

The prior actual Hosted preflight remains applicable to this unchanged migration: PostgreSQL 17.11, matching target/installation, five registered versions, no collisions, operator privileges, strict TLS, unchanged private baseline and CLI 3.1.0 dry-run exit 0 listing only Slice 04. These are **reused prior observations**, not new Hosted queries. The pooled startup read-only setting was not honored; explicit read-only transactions and separately reviewed non-mutating CLI behavior were the verified boundaries. This task did not repeat that preflight or access Hosted.

Retain its release conditions: recheck target identity, candidate hash and sole-pending version immediately before a separately authorized release; use bounded lock/statement waits and a quiet window; retain the private baseline; run release smoke SQL plus full relevant new-object ownership/grants/RLS/constraint/trigger checks; verify zero pilots and disabled activation; compare original-column learner/Auth/configuration evidence; inspect registry/schema before retrying any interrupted operation. Preserve the accepted encrypted recovery material and its **29 November source snapshot** limitation: it cannot restore subsequent learner changes. No new backup/restoration work was performed. Genuine activation remains a separate post-Slice-05, verified clean-data decision.

### Updated cleanup inventory — review only

The earlier exact-path cleanup table remains historical and applicable. The following updates distinguish reusable sources from disposable execution copies. `cleanup-artifacts.json` / `cleanup-artifacts-final.json` in final evidence enumerate exact run paths, files and junction targets; the private review locator is retained only there, outside the proposed Git contents. No whole-directory deletion or consolidation is recommended.

| Exact path or defined group | Purpose / references | Disposition and safeguards | Verification after an approved removal |
| --- | --- | --- | --- |
| All 39 paths in the proposed manifest below | Approved application, SQL, reusable tests/tools and reports | **Keep/version** after separate Git approval; tests and helpers are not disposable logs | Normal affected checks if edited; no removal proposed |
| Six `.compatibility-verification/browser-179633*/app` copies enumerated in the original cleanup table and final inventory | Original Slice 04 browser source/build copies; sibling logs/images/manifests are referenced above | **Ignore now**; only exact `app` copies are regenerable removal candidates after approval. Keep sibling evidence, including failed-run history | Confirm evidence links/hashes and junction boundaries; no app regression required if source remains untouched |
| Four `.compatibility-verification/slice04-quality-179633*/app` copies enumerated in the original table/inventory | Earlier build-source copies, including incomplete attempts | Same disposition; preserve quality logs outside `app` | Same filesystem/evidence check |
| `.compatibility-verification/progress-ui-20261203T215506Z-9174dc7c/before-progress/` and parent baseline manifests | Historical renderer required by `scripts/verify-progress-ui.mjs` for before/after comparison | **Keep/ignore**; deleting it breaks that documented verification command. Not a source-cache cleanup candidate | A replacement comparison source and focused UI verification would be needed before any approved removal |
| The five exact `checks-*` children listed in final inventory under that UI parent | UI attempts and final screenshots/logs/outcomes | Keep evidence; only each `app` copy is a later removal candidate. Preserve the accepted/final captures and prior failures | Evidence/link/junction checks; rerun UI only if a reusable input is changed |
| `.compatibility-verification/progress-adoption-1796404724162-82d1c0c7-8b16-4abe-8e23-53e8e60531e2/`; `.compatibility-verification/progress-adoption-focused-1796404771230-93ddd924-3012-4091-ad1e-bcf0dbd926a2/` | Initial fixture-expectation failure, passing lint/typecheck, corrected six-test rerun | **Keep/ignore** as the preceding correction's audit history; no generated source copy or junction exists | No product rerun for a later approved evidence archival; update references |
| `.compatibility-verification/slice04-final-1796405889339-add27b01-c733-4a83-96a1-6ffd3159a66b/` | This task's hashes, commands, results, inventory, sensitive scan and runner | **Keep/ignore** evidence. Only incomplete `app/` and `quality-work-dc52e813-7785-463e-a20b-cad879c5264d/app/` are regenerable candidates after approval | Evidence/link/junction checks; preserve `before-files.json` and runtime-output preservation results |
| `.compatibility-verification/browser-1796406106792-5b2437a9-7c56-4e68-a176-8404a4862e86/` | Final authenticated workflow, lint and preservation evidence | Keep logs/screenshots/manifests; `app/` only is a later source/build-copy removal candidate | Evidence/link/junction checks |
| `.compatibility-verification/slice04-verify-6fde34.mjs`; `.compatibility-verification/slice04-hosted-review-20261203.mjs`; final run's `quality.mjs` | Temporary quality/preflight runners; referenced by historical/current execution evidence | **Keep/ignore** until acceptance; never commit. Hosted runner is not an everyday adapter and must not be casually rerun | No product test for later approved removal; preserve exact command/source evidence |
| Four exact `.compatibility-verification/credentials-*` fixtures already listed in the original inventory | Synthetic DPAPI/custody verification; manifests/brokers/encrypted fixture payloads | **Keep private/ignored** pending explicit disposition; do not confuse with real custody. Other earlier credentials directories remain outside this cleanup scope | Confirm synthetic-only scope and retained evidence before any approved archival/removal |
| `.compatibility-verification/reports/` Slice 04 log paths already listed above | Required original unit/native/static verification evidence | **Keep/ignore**; no directory-wide deletion | Evidence/reference verification only |
| Existing protected Hosted `slice04-review-6d374a0f88ff43caaef7bdce2c62da17/` outside the repository | Private baseline, actual target/catalog/privilege evidence, dry-run command and after comparison | **Keep protected, exclude from Git**; exact locator retained privately. Its `cli-context` and empty CLI home are part of release audit evidence, not current cleanup candidates | No removal proposed |
| Everyday environment/custody, `.coach-disable/`, `.next-hosted-local/`, original Local archive and existing learner/recovery evidence | Operational controls and protected real-use history | **Preserve unchanged**, outside cleanup candidates; owner documents remain separate | No removal proposed |

All inspected `app/node_modules` junctions resolve to `C:\Freelance\english-vocabulary-habit\node_modules`. The incomplete first final-run copy and earliest incomplete quality copy have no junction. Never recurse into these links or treat the real dependency directory as a generated-copy deletion target. The inventory records every exact inspected link; source/build-copy recommendations require a later resolved-path check at execution time.

### Proposed Git scope — not staged

Propose one coherent 39-file commit: **`feat(progress): add pilot analytics and owner-controlled plan adoption`**. The private/ignored execution artifacts above must not be included. Manual candidate review and limited private-key/API-secret/JWT/password-URI pattern checks found no matching secret/private learner payload; this is not exhaustive proof of absence. Source contains synthetic generated fixtures, not copied real learner evidence. No dependency/operational configuration change is proposed.

Application source (22):

```text
src/app/actions.ts
src/app/globals.css
src/app/page.tsx
src/app/progress/loading.tsx
src/app/progress/page.tsx
src/components/session-editor.tsx
src/components/session-history.tsx
src/components/shell.tsx
src/features/learning/actions.ts
src/features/learning/summary.tsx
src/features/progress/actions.ts
src/features/progress/calculate.ts
src/features/progress/calendar.tsx
src/features/progress/contracts.ts
src/features/progress/controls.tsx
src/features/progress/dashboard.tsx
src/features/progress/plan-numbers.tsx
src/features/progress/progress.css
src/features/progress/quantities.tsx
src/features/progress/repository.ts
src/features/progress/summary.tsx
src/proxy.ts
```

Migration and verification SQL (2):

```text
supabase/migrations/20261203000100_slice04_progress.sql
supabase/verification/slice04_release_checks.sql
```

Reusable tests/scripts (13):

```text
scripts/audit-e2e-local.mjs
scripts/verify-progress-ui.mjs
tests/concurrency/postgres.test.mjs
tests/e2e/progress-ui.spec.ts
tests/e2e/progress.spec.ts
tests/helpers/database.mjs
tests/helpers/disposable-coach-stack.mjs
tests/helpers/isolated-source.mjs
tests/helpers/progress-fixtures.mjs
tests/helpers/progress-ui-fixture.mjs
tests/progress-adoption.test.mjs
tests/progress-database.test.mjs
tests/progress.test.mjs
```

Documentation (2):

```text
docs/Vertical_Slice_04_Implementation_Report.md
docs/Vertical_Slice_04_Progress_UI_Correction_Report.md
```

Owner-added documents **excluded pending separate disposition**: `docs/English_Vocabulary_Habit_Project_State.md` and `docs/Vertical_Slice_03_Retrospective_and_Lessons_Learned.md`. Preserve both unchanged. The approved kickoff is already committed and unchanged, so it is not a new commit candidate.

Only three reusable verification files changed during this final task: `tests/helpers/progress-fixtures.mjs`, `tests/e2e/progress.spec.ts`, `tests/e2e/progress-ui.spec.ts`; this report received the dated addendum. All other current implementation/UI/adoption differences predate this task. Final source/runtime preservation, index/whitespace and inventory results are retained alongside the final evidence. No application defect requiring an implementation change was found. Remaining actions are separate owner approval of Git scope, any exact cleanup subset, Hosted migration execution and targeted post-release acceptance; genuine activation/adoption and Slice 05 remain excluded.

### Final preservation observations and limitations

Final Git baseline remains `master` / `e82329d9065c67694b1922798f5cd35bddb11a86`; **13 modified tracked files, 28 untracked files, empty index**, no tracked deletion and no staging/commit/push. The proposed 39 files exclude the two owner inputs. `git diff --check` exits 0; the separate candidate-code scan includes untracked files and found zero trailing-whitespace, missing-final-newline or conflict-marker issues. The final 39-file sensitive-pattern scan also has zero findings. No task-start source/configuration file was deleted; exactly the four authorized test/report files listed above changed.

The strict 389-file everyday-output comparison did **not** pass unchanged: 19 old Turbopack cache files disappeared and three live metadata/trace files changed (`CURRENT`, `LOG`, `dev/trace`). These observations are preserved in `final-preservation.json` and `runtime-preservation-diagnosis.json`; do not treat the earlier collector as a clean whole-output preservation result. Its initial modified-file count of 12 was a whitespace-trimming counting error; the raw Git status recount is 13.

A bounded owner-context, read-only process check confirmed that the existing managed node process and port-3000 listener are active, with start times preceding this task. The sandbox's silent process/listener lookup had not exposed them. Verification commands point to isolated copies and output directories; no process-control operation or request to the real application was made. Live cache maintenance is consistent with the observed changes, but the exact writer was not independently traced. Preserve the runtime and all remaining cache/trace evidence; do not reset or restore those files. The final runtime check passed for **349 non-cache files**, with zero changed/missing/added non-cache outputs; private daily configuration and `next-env.d.ts` also match the initial hashes. Port 3004 has no remaining listener. `runtime-preservation-final.json` records these narrower guarantees without overriding the failed whole-output comparison. This is an evidence limitation, not a confirmed migration or application defect.

## Final Hosted Release & Owner Acceptance — 5 December 2026

**Functional verdict: RELEASED AND VERIFIED within the approved scope.** The owner has accepted the implementation, corrections, cleanup, Hosted release and all eight read-only authenticated browser checks. This addendum supersedes affected pending-status statements above; the original report and earlier addenda remain historical evidence. Final documentation Git, canonical State consolidation and explicit overall Slice 04 closure remain outstanding.

### Completed release and acceptance

- The owner accepted the six-copy cleanup and retention of twelve log-containing copies. The retained `cleanup-exec-b446f16f61574a46a3bb9198c2fdfcbf/resume-result.json` records completion, preservation checks and four safely unlinked junction entries. Its historical pre-implementation Git baseline is not the final release baseline.
- Implementation was committed on `master` as `00b8ae215b1c48f81b07fc86088dcb02e5d8440f`, parent `e82329d9065c67694b1922798f5cd35bddb11a86`, with the approved 39 files. Successful push and remote equality were owner-confirmed; this closure task did not contact the remote.
- The owner intentionally removed the two excluded local documents, `docs/English_Vocabulary_Habit_Project_State.md` and `docs/Vertical_Slice_03_Retrospective_and_Lessons_Learned.md`, before release. Copies remain in the ChatGPT Project. Their absence was explicitly approved and neither was recreated.
- On 5 December 2026, current target, strict TLS, operator permissions, prerequisites, fresh private integrity baseline and sole-pending dry run passed. The approved Slice 04 migration was applied once, CLI exit 0, without retry, rollback or migration-history repair.
- Exactly six versions were registered: `20261114000100`, `20261114000200`, `20261120000100`, `20261120000200`, `20261127000100`, `20261203000100`. All five prior migrations remained intact. Slice 04 SHA-256 remained `0B982C55BDE999D8B4949987D25BB6D065CC95D491ED8BA6707EF3613F213E4F`.
- Actual Hosted database verification finished with **91 passed, zero failed**: expected schema, validated constraints, three triggers, nine function definitions, ownership, grants, RLS, owner isolation, RPC privileges and protected search paths. Original-column comparisons across eleven learner/evidence tables, Auth, schedules, accepted assessments, session history, protected configuration and dispatch evidence matched. Only expected additive schema effects were present; no historical dates were backfilled.
- Hosted observations confirmed **zero pilots, activation disabled, no adoption and effective quantity two**. The release-check SQL passed. Operator-assisted owner-role/JWT reads ran in rolled-back read-only transactions; these established read boundaries, not normal browser authentication.
- Earlier isolated automated calculation, adoption, concurrency, database and responsive UI evidence remains applicable within its recorded limits; it was not rerun for this documentation task. It supplies mutation-path evidence that was intentionally not exercised on Hosted.
- The owner separately confirmed **8/8 read-only authenticated browser checks**: Progress load/reload, Development Preview, distinct indicators, historical disclosure, unavailable activation, two-word default, session history and saved-word evidence. This is owner manual acceptance. Automated Hosted browser verification was not resumed after the URL-confidence safety stop; Hosted write journeys were intentionally not run.

Two release-verifier interruptions were corrected in ignored runners: PostgreSQL `name[]` was returned as text instead of the assumed array, and an exclusive evidence filename collided with an existing record. Final read-only verification passed; neither interruption was a migration failure. Requested pooler startup limits (10-second lock / 120-second statement) were not independently confirmed as enforced; the observed server statement limit was two minutes and the client bound was 180 seconds.

### Final evidence disposition — local read-only inspection

Verification paths below are relative to `.compatibility-verification/` unless stated otherwise and remain excluded by the existing ignore rule. Application paths are repository-relative; protected custody stays outside the repository. Exact retained-copy paths and historical link targets remain in `cleanup-artifacts-final.json` and `resume-result.json`; no new inventory file, deletion, relocation or ignore-rule change was made.

| Path or coherent group | Classification, dependency and risk | Final recommendation |
| --- | --- | --- |
| Twelve `app/` copies enumerated in `cleanup-exec-b446f16f61574a46a3bb9198c2fdfcbf/resume-result.json` | Historical evidence containing required nested development logs; source/build portions are regenerable but the copies are not disposable as a group. All twelve exist; twelve inventoried dependency junctions resolve to the recorded real dependency directory. | Keep ignored in place. No further cleanup. |
| `progress-ui-20261203T215506Z-9174dc7c/before-progress/` and `baseline-manifest.json` | Required reusable historical comparison input. `scripts/verify-progress-ui.mjs` explicitly copies it; removing it would break the documented comparison. | Keep ignored with manifests. A fresh clone alone cannot reproduce that historical comparison. |
| `slice04-final-1796405889339-add27b01-c733-4a83-96a1-6ffd3159a66b/` and the inventoried final browser/UI logs, captures and manifests | Required verification evidence and historical attempts, including commands, outcomes and narrower runtime-preservation results. All 138 inventoried log/screenshot/manifest references are accessible. | Retain evidence and reusable inputs; the six previously removed copies remain absent. |
| `cleanup-exec-b446f16f61574a46a3bb9198c2fdfcbf/`, including `resume-result.json` | Required cleanup execution/preservation proof; manifests and temporary runners explain the corrected size summaries and bounded resume. | Keep ignored; do not rerun destructive runners. |
| `slice04-release-gate-1796463628804-979e7492-2b40-48bd-9099-84cc4e5cbceb.json` | Historical evidence of the correctly blocked document-preservation gate and later owner-approved reconciliation. | Keep ignored; do not replace with a success record. |
| `slice04-release-20261205-operator/final-release-summary.json` and five `.mjs` runners in that directory | Required release audit evidence; not normal runtime/build/test dependencies. The summary's pending manual-acceptance status accurately records its earlier timestamp. Runners depend on private custody and some can mutate Hosted. | Keep ignored and unchanged, without execution. This addendum records subsequent owner acceptance without overwriting historical results. |
| Protected Hosted release/preflight evidence, private baselines, execution outputs and existing recovery material (external custody; locators omitted) | Required private evidence; 31 current release files and relevant recovery records remain accessible. Encrypted recovery package exists. Local existence checks are not a new restore or Hosted audit. | Keep protected in existing custody, excluded from Git. Never copy payloads or private locators into these documents. |
| Existing source/tests/scripts, synthetic credential fixtures, real dependencies, environment/custody, managed runtime/build outputs and original Local archive | Required or reusable protected inputs; no new release-artifact dependency requiring removal was found. | Preserve unchanged. No runtime control or archive operation. |

No artifact was established to be obsolete. **Close cleanup with retention**: additional removal offers no necessary closure benefit and risks losing evidence. Post-edit comparison confirmed all 204 selected evidence/input fingerprints unchanged, without recursive traversal through directory links. No extra repository report or execution artifact was created.

### Accepted limits and remaining gates

Retain the historical actual-action-date gaps, incomplete whole-runtime-cache comparison (the narrower non-cache guarantee is the supported result), ignored historical UI dependency, limited sensitive-content assurance, unisolated historical activation/stylesheet causes and unverified educational AI quality. The accepted recovery source snapshot is **29 November 2026** and excludes later learner changes. The fresh read-only integrity baseline is **not a backup**. No new backup, restore, Hosted query, browser replay, application test or build was performed for closure.

The [owner-approved retrospective](Vertical_Slice_04_Retrospective_and_Lessons_Learned.md) and Hybrid Deliverable-Based Development refinement were approved on 5 December 2026. The retrospective preserves its substantive findings and mandatory task-granularity comparison. The only proposed documentation Git paths are this report and that retrospective, with message `docs(slice-04): finalize release and retrospective`. Owner review, separately authorized Git execution, canonical State consolidation and explicit formal closure remain pending. Accepted application functionality stays frozen; no Slice 05, activation, adoption or further cleanup is authorized here.
