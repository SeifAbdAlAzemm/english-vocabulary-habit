# Slice 03 — Milestone 4: Day 0 offline feedback integration

Scope: Day 0 only. Decisions D01–D09 remain authoritative. No Day +7 application integration, full wizard, paragraph/quick-recall UI, live provider or hosted release is included.

## Delivered journey and boundaries

The existing Session Editor saves the original sentence through the existing word RPC and navigates to My Words. A Day 0 Coach panel now sits beside that saved evidence. Loading the panel only reads state; a learner must explicitly request feedback before any workflow or call is created.

The journey is saved sentence → accepted evaluation → persisted second attempt / explicit inability / score-2 acknowledgment → accepted correction → explicit persisted reveal. Reload and sign-out/sign-in restore the database stage. Coaching never updates the word, schedule, session draft, timer, dates, completion or legacy placeholder feedback columns. Closed-history follow-up is separate evidence and cannot reopen or complete its session. First-day MVD remains AI-independent. Review UI is unchanged.

| Boundary | Implementation |
| --- | --- |
| Server Action | `src/features/coach/actions.ts`: calls existing `requireLearner()` before request handling, rejects extra fields, derives owner from Auth and binds the repository to the saved word. Browser owner IDs, scores, corrections and provider configuration are rejected. |
| Coach Service | `service.ts`: reads canonical evidence, reuses accepted results, claims one stage, calls the engine outside transactions, commits through the trusted RPC and reads persisted state again. It never returns uncommitted model output as an assessment. |
| Repository | `repository.ts`: `server-only`; authenticated RPC for reads/choices/reveal, private local service credential for only open/claim/finish. Every privileged operation rechecks the authenticated saved source; SQL verifies owner/source/workflow/call relationships again. |
| Engine | Accepted Milestone 3 engine, schemas, rubric, prompts and fake-provider implementation are unchanged. Only linguistic target/sentence and stored evaluation/choice enter the engine. |
| UI | `panel.tsx`: displays **Mock / Test Feedback**, score/reason/hints, explicit learner gates, pending/failure/retry status, preparation and separate reveal. A synchronous busy guard blocks duplicate local clicks; SQL handles tabs/races. Account-specific component keys prevent retaining another account's panel state. |

The finite fixture catalog is not a grading algorithm. Unknown first or second sentences return configuration-missing, never invented scores. Mock results establish software behavior only, not linguistic quality or mastery.

## Proven reveal defect and additive correction

The accepted persistence migration granted authenticated owners SELECT on correction columns and exposed them unchanged through the security-invoker `coach_results` view. The previous learner-choice gate was enforced, but an accepted correction could be fetched before the explicit reveal action.

`tests/day0-security.test.mjs` reproduces both reads on the original migration, applies the new migration and proves that both reads disappear until reveal, without changing existing evidence.

New migration: **`20261120000200_vertical_slice_03_day0_security.sql`**. The accepted Slice 03 persistence migration and both deployed migrations remain unchanged.

- Tightens `call_owner` RLS: evaluation rows remain owner-readable; correction rows require the workflow's persisted reveal timestamp. This covers direct SELECT and the invoker view, including explanation/pattern/alternative. No new browser DML permission is granted.
- Adds owner-checked `coach_day0_state(uuid)`, authenticated-only, with an explicit safe projection. Correction fields remain null before reveal; safe transport status supports reload. It returns no lease, request key, reservation or privileged credential. The application DTO also masks early correction data defensively.
- Adds nullable, bounded `coach_calls.engine_version`; existing rows remain null. No historical result is backfilled or rewritten.
- Extends the trusted-only claim response with the immutable claimed configuration so the engine can verify versions and honor the claimed timeout/output limits. Optional stage-specific prompt versions retain the old single-version policy fallback. The owner advisory lock, owner-wide physical fence, uniqueness, quotas, isolation behavior and lease/commit contract remain intact.
- Leaves `coach_private.policy()` empty. The migration enables neither mock nor live calls.

The service requires claimed mock provider/model and engine/prompt/rubric/schema versions to match the actual engine. A mismatch becomes a classified failure, not an accepted result. Expiry read status uses the statement timestamp; commit fencing still uses the existing actual database clock.

## Disposable mock environment and isolation

`tests/helpers/disposable-coach-stack.mjs` starts its own local Supabase project with a generated `coach-m4-<24 hex>` ID, independent API/database/shadow ports, temporary configuration, its own copied migrations, and fresh Auth/database volumes. It verifies a local Docker pipe/socket, loopback API port, the actual Slice 03 table/read-RPC presence and initially empty policy before replacing policy **only in that fixture**. It never resets or migrates the existing application database.

The fixture policy has synthetic limits: 100 calls per owner/UTC day, 4 attempts per stage, 10-second leases, 200-ms engine timeout, 800 output tokens, and zero reserved/daily monetary cost. These are finite offline test limits, not live model prices, approved production settings or educational-quality allowances. All call states still consume the existing count accounting.

Application enablement requires every condition:

1. Development/test runtime; production is rejected.
2. `COACH_OFFLINE_ONLY=1`.
3. A unique `COACH_OFFLINE_FIXTURE_ID` matching the protected database policy marker.
4. `COACH_LOCAL_SERVICE_ROLE_KEY`, held only in server process memory.
5. HTTP loopback Supabase root URL on a non-default API port; hosted URLs and the existing local API port 54321 are rejected.

The usual public Supabase URL/publishable key are also overridden only in the fixture server process. No `.env` file is edited. An OpenAI/provider key cannot select a provider: the only wired provider is the exact deterministic fixture lookup.

Cleanup stops only the Next process tree launched by the harness and the exact generated Supabase project. Generated filesystem paths are checked before cleanup. Containers are checked absent afterward. Interrupted-run fixture cleanup is verified by exact project labels; the original stack is excluded. The CLI truncates project IDs above 40 characters, so fixture IDs deliberately stay below that bound.

The existing local application's migration list was read-only checked as `20261114000100`, `20261114000200`; neither Slice 03 migration was applied there. No hosted endpoint is used by the acceptance harness. The previously quarantined `.next` backup is unrelated and retained.

## Failure, recovery and concurrency evidence

- Missing local configuration: no workflow/claim/provider call. Missing exact fixture: failed call with configuration-missing, canonical evidence retained.
- Timeout, rate limit, refusal, unavailable provider and malformed output: no accepted assessment; explicit retry is bounded by SQL limits.
- Provider success with failed commit: no unofficial result returned; read-back resolves uncertainty, and a current claim can be finalized as commit-failed. Explicit retry recovers.
- Lost response after successful commit: read-back returns the accepted result without another engine invocation.
- Active/same-key claim: returns in-progress without a second invocation. Expired claim/late commit cannot win; a fresh request can recover.
- Conflicting learner choices cannot replace the first choice. Score 2 acknowledgment is legal only after score 2. A normalized copy is not a genuine second attempt.
- Evaluation, choice, correction-ready-before-reveal and revealed stages survive reload. The first reveal timestamp is idempotent.
- Direct table/view/RPC reads cannot expose accepted correction before reveal. Authenticated HTTP requests with another owner's word or forged scores are rejected; anonymous requests are redirected and cannot mutate evidence. Privileged keys are checked absent from browser scripts.
- Two browser tabs and native concurrent PostgreSQL connections verify single accepted outcomes. Historical session snapshots stay unchanged after follow-up.

## Verification

Final command outcomes are recorded after the last run. Counts include Node parent tests; a failure is never counted as a skip or a pass.

| Command | Actual result |
| --- | --- |
| `npm test` | 110 passed, 0 failed/skipped |
| `npm run test:concurrency` | 39 passed, 0 failed/skipped; real temporary native PostgreSQL cluster |
| `npm run test:database:local` | 1 passed, 0 failed/skipped; actual Supabase roles and zero strict SQL warnings/errors |
| `npm run test:runtime` | 24 passed, 0 failed/skipped: 14 new Coach tests including parent, plus 10 accepted runtime tests |
| `npm run eval:offline` | 40/40 software fixtures; 0 human-reviewed labels; educational quality NOT RUN |
| `npm run lint` | Passed, zero warnings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed in the original checkout with unchanged Turbopack configuration; compilation, TypeScript and 8/8 static-generation steps complete |
| `git diff --check` | Passed |

Production CSS contains all five required root-layout utilities, all five original color tokens and no unresolved Tailwind directives. All files referenced by 9 route trace manifests (1,119 references) exist. Hash comparison against the accepted full-working-tree recovery copy confirms the complete Engine directory, all three prior migrations, dependency lockfile, Next configuration, global CSS, Supabase configuration and TypeScript configuration are unchanged. The exact milestone delta is 14 new files and 5 modified files, listed below. The manual helper also fails closed before stack creation when test credentials are absent.

Fault-injection service tests use PostgreSQL evidence in PGlite; they supplement, rather than substitute for, real Auth/API/RLS and native concurrency acceptance. The old runtime suite still exercises accepted Slice 01/02 behavior; only the new separate stack is counted as Slice 03 browser coverage. Runtime files execute sequentially to avoid sharing the generated test output directory concurrently.

Initial verification exposed a SQL volatility annotation mismatch, fixture project-ID truncation/cleanup, and browser navigation/locator/redirect assertion mistakes. These were corrected without relaxing ownership, reveal or evidence gates. The final table supersedes those failed attempts. A tool-runner interruption also invalidated pending results; those runs were not reported as passes.

## Local manual acceptance

Prerequisites: installed dependencies, Node, Docker Desktop running, and free localhost port 3002. No new package, real provider key or existing database reset is needed.

In a fresh PowerShell terminal, supply credentials for a **disposable local** learner; do not use a real account password:

```powershell
$env:COACH_TEST_EMAIL = 'coach-manual@example.test'
$coachTestPassword = Read-Host 'Disposable local password (at least 8 characters)' -AsSecureString
$env:COACH_TEST_PASSWORD = [System.Net.NetworkCredential]::new('', $coachTestPassword).Password
npm run coach:local
```

The command creates a separate fixture stack/learner and starts Next on `http://localhost:3002`. Keys and passwords are not printed or written to environment files. Sign in with the supplied test credentials. If the port is occupied, the helper fails rather than reusing an unknown server.

1. Start a regular routine. On a review day explicitly choose exceptional learning before starting. Use synthetic meaning/example notes and `https://example.test` as attribution. Hide notes, write the exact fixture sentence below, and save. The first sentence remains canonical and immutable.
2. In My Words, find **Mock / Test Feedback**. Request feedback; reload before choosing. Check score/reason/hints persist and no correction appears.
3. Save the appropriate learner step. Reload again. Prepare correction, then reload **before revealing**: only the reveal button should be present. Explicitly reveal; check the first score stays unchanged. Sign out/in and verify the saved stage.
4. Return to Session: recovery is paused, saved word counts are intact and new coaching has not changed the timer/draft. Learning still has no new completion UX; quick recall and the full wizard remain deferred.
5. Repeat with a second supported word, choosing its exact supported second sentence or explicit inability. A third word requires explicitly selecting 3; the plan stays 2. Two tabs may request feedback, but cannot accept two first assessments.

| Target | Exact first sentence | Mock score / supported learner step |
| --- | --- | --- |
| `analysis` | `My analysis explains the weekly results.` | 2, zero hints; `No correction needed` or explicit inability. Natural version stays identical. |
| `derive` | `We derive our estimate of last month's measurements.` | 1; `I can't correct it`, or second attempt `We derive our estimate from last month's measurements.` |
| `policy` | `The team discussed its plans yesterday.` | 0; explicit inability, or second attempt `The team discussed its policy yesterday.` |

These exact-match fixtures use target and first sentence only; meaning/example notes are not sent as authoritative truth. Different capitalization, whitespace, first text or second text may have no fixture. That is an honest unavailable result, not a learner grade.

For failure checks use a fresh fixture learner/stack (target uniqueness prevents replacing an existing first sentence). With target `analysis`, supported failure sentences are `This synthetic analysis tests timeout.`, `This synthetic analysis tests rate_limited.`, `This synthetic analysis tests refusal.`, `This synthetic analysis tests provider_unavailable.`, and `This synthetic analysis tests invalid output.` An arbitrary different sentence exercises missing-fixture handling. Reload must preserve the first sentence with no invented assessment.

For historical follow-up, save a supported word, close the session unfinished, then request coaching. Verify the closed-session notice and unchanged Session history. The automated suite additionally tests closed-row snapshots, failed/lost commits, stale leases, API grants and HTTP payload forgery.

Stop the helper with **Ctrl+C**. It removes only its printed generated test project and its server. Never use `supabase stop --all` or a reset of the existing project. If a process is externally interrupted, identify its printed disposable project by exact labels before targeted cleanup. Remove the temporary password variable afterward:

```powershell
Remove-Item Env:\COACH_TEST_PASSWORD
```

## Files in this milestone

New files:

- `docs/Vertical_Slice_03_Milestone_04_Implementation_Report.md`
- `scripts/coach-local.mjs`
- `src/features/coach/actions.ts`
- `src/features/coach/contracts.ts`
- `src/features/coach/mock-fixtures.ts`
- `src/features/coach/offline-config.ts`
- `src/features/coach/panel.tsx`
- `src/features/coach/repository.ts`
- `src/features/coach/service.ts`
- `supabase/migrations/20261120000200_vertical_slice_03_day0_security.sql`
- `tests/day0-security.test.mjs`
- `tests/day0-service.test.mjs`
- `tests/helpers/disposable-coach-stack.mjs`
- `tests/runtime/coach.test.mjs`

Modified files:

- `src/app/words/page.tsx`: saved-word Coach panel.
- `src/components/session-editor.tsx`: regular-learning explanatory text only.
- `package.json`: manual fixture command and sequential typed runtime tests.
- `tests/helpers/coach.mjs`: shared native/PGlite reveal regression.
- `tests/fixtures/coach-local.sql`: actual Supabase role read-gate checks.

Other pre-existing Milestone 1–3 changes remain in the working tree. No Coach Engine, deployed migration, accepted Slice 03 persistence migration, lockfile, Next/Tailwind configuration or global stylesheet is changed by Milestone 4.

## Remaining boundaries

Mock feedback is not an approved educational model assessment. Real-model quality, reviewed golden labels, model/provider/budget approvals, Day +7 integration (Milestone 5), full wizard/paragraph/quick-recall/completion UI (Milestone 6), deployment and Git actions remain separate gates. Unknown fixtures are intentionally unsupported. There is no background worker or automatic provider retry; abandoned leases require explicit recovery. The panel is in My Words and retains the existing navigation/pause behavior; full in-session coaching/timer UX belongs to the later wizard. No new full-learning completion action is offered.

No hosted deployment/change, live or paid provider call, dependency installation, Git commit or push occurred. Stop for manual Milestone 4 review before Milestone 5.
