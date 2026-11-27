# Slice 03 — Milestone 6: Complete Regular Learning Wizard

Date: 21 November 2026 (Africa/Cairo). Scope: complete regular-learning UI and authenticated operations using the accepted, deterministic offline Coach. Awaiting manual review. Milestone 7, live models and deployment are not included. D01–D09 remain authoritative.

## Delivered journey

The existing Session Editor now supports due reviews → actual word-count selection → word acquisition → persisted Day 0 feedback → explicit continuation → optional paragraph → session-end quick recall → explicit Finish Session → read-only history.

The editor still owns its single stopwatch, browser lock, local/cloud recovery, serialized draft writes and optimistic version. The new internal `src/features/learning/` module supplies a minimal evidence projection, existing-RPC actions, a derived presentation step, quick-recall UI and a shared truthful summary. It does not own another session lifecycle or Coach workflow.

### Reviews, quantity and acquisition

- Existing `ReviewPanel`, structured Day +7 copy checking, recall/remedial/reveal/check and separate optional Day +7 evaluation remain in use. New-word entry stays hidden until the current queue and started answer checks are cleared. SQL independently rejects acquisition with outstanding due reviews.
- Planned count remains the persisted constant two. The existing selector explicitly chooses 1/2/3 actual words and cannot select below the saved count. Acquisition stops at that count; adjustment still passes the existing session/version/word-limit guards. One actual word never becomes a two-word daily target claim.
- Word-entry fields and the listen/say prompt are reused. AWL source attribution is manual; the app continues to state that ordering is not automatically verified. Definition and example disappear while composing the original sentence.
- Regular saves use existing `save_learning_word`, validating actual current local date, current-day exceptional consent and current reviews. They stay inside Session and open the saved word's Coach. MVD retains its legacy `save_session_word`/My Words path and its accepted completion predicate.
- An old unsaved word date is retained on recovery and requires the explicit **Use today's learning date** action. Saved word dates are never changed. Exceptional consent is tied to the current date in the existing learning draft; old-day consent does not enable new review-day acquisition.
- Review-only sessions never become learning sessions. Their UI explains that the learner must finish or explicitly close the review draft and then start a separate regular session with current-day consent. The obsolete in-draft conversion affordance was removed; SQL already prohibited it.

### Persisted Coach and recovery

The accepted Day 0 panel, actions, service, repository, engine and claim/commit RPCs are reused. The panel gained optional wizard callbacks, disabled state and a controlled unsaved second-sentence draft. The standalone My Words panel keeps working without those props. There is no new provider seam, result table, scoring algorithm or model configuration.

Each original is saved before feedback is available. Evaluation, independent second attempt / explicit inability / score-2 acknowledgment, correction preparation and explicit reveal remain separate persisted gates. Loading/restoring only reads state. Accepted outputs are official only after the existing trusted commit/read-back. The application never creates a grade for an unsupported first or second sentence.

An explicitly revealed correction stays visible until **Continue after feedback**. This also works when an old saved word had no wizard focus hint. A mounted-panel guard prevents a late read/action response from refocusing an old word or changing a later wizard step after navigation. Backend committed evidence remains available on reload.

The browser's consumed-word recovery branch previously replaced the entire cloud draft with a blank word. It now removes only known consumed word fields and retains learning, paragraph, review, wizard and recovery metadata from the canonical cloud draft. Same-version local restoration no longer replaces database-owned identity/status/planned/date fields with a local snapshot. Official scores, corrections, choices and recall results are never stored in local storage.

### Optional paragraph and learner drafts

`draft.learning.connected_paragraph` remains the optional bounded 5000-character paragraph. The existing sync path persists it without replacing unrelated draft keys. Explicit save/continue and skip flush the draft through the same versioned editor operation. Skip does not delete existing paragraph text. It is excluded from completion and Production Accuracy.

Additional bounded learning UI hints are `focus_word`, `end_step`, and the current unsubmitted `second_word`/`second_sentence`. They guide presentation and preserve unfinished learner text; they cannot satisfy official evidence gates. The second-sentence draft is cleared after the immutable learner choice is accepted. Known draft fields are validated on sync/closure; unrelated existing metadata is preserved. Paragraph and unsubmitted self-correction text remain inspectable as plain read-only text after closure.

### Quick recall and Finish

Quick recall shows the target, then records Remembered/Forgot through existing `day0_practice`. Only after that first write can the learner reveal the meaning, then explicitly acknowledge checking it. The first result, reveal and check survive reload and sign-out/in. A checked Forgot qualifies procedurally and creates no remedial or scheduled review.

The new server-only read projection fetches meanings only for words with a persisted recall reveal. It never fetches correction bodies; those still use the existing reveal-protected Coach paths. UI presentation hints cannot expose an unrevealed answer or mark a gate complete.

Later-day retrieval is visibly `delayed_session_practice`, including a preview before its first write. After a first result exists, the displayed timing class comes from that immutable record, not today's changing calendar. Database time and validated IANA timezone determine each actual result/reveal/check date separately. No missed immediate result is invented, and no quick recall becomes +1/+7 retention.

**Finish Session** calls existing `complete_learning_session`. Its UI readiness comes from existing `session_has_completion_evidence`, not local flags. SQL still requires the selected saved count, required reviews/started checks, each accepted evaluation/choice/correction/reveal, and each checked quick recall. A paragraph is not required. Existing MVD/review branches and closed-row guards are unchanged.

The summary displays planned/selected/actual words, answer-checked review cards, stored active intervals, original session date, recorded actual completion date/timezone, individual recall/check dates, delayed labels, pending learner work and outstanding scheduled milestones. Review counts use `review_feedback.session_id`, including a partial attempt that began in an older session and was checked here. It adds no mastery, streak, percentage or Production Accuracy calculation. The old generic completion message's claim of a newly awarded active day was removed: later closure alone cannot create another activity award.

## Data ownership, dates and database impact

| Responsibility | Authority / implementation |
| --- | --- |
| Original sentences and dates | Existing `words` and `review_productions`; no new authoritative copies or edits |
| First assessment, choice and correction/reveal | Accepted Coach persistence and trusted RPCs; engine/service unchanged |
| Quick recall | Existing `day0_recalls` and `day0_practice`; immutable first result and independently stamped reveal/check |
| Workflow presentation / paragraph / unfinished correction | Existing owned `study_sessions.draft.learning`; versioned sync and bounded known fields |
| Ownership | Every new Server Action calls `requireLearner`; no browser owner ID or privileged credential accepted |
| Completion | Existing database predicate and `complete_learning_session`; no client completion flag |
| Time | The original editor's active intervals/heartbeat/pause/recovery; no second stopwatch |

**No database migration was added or edited.** All four accepted migration files remain unchanged. All SQL authorization, stage ordering, row locks, uniqueness, conservative budget accounting and stale-lease fencing are reused. Learning operations use the authenticated client; no additional privileged write capability was added.

The approved cross-midnight distinction is retained: current due reviews gate any further new-word acquisition; the existing completion predicate covers obligations through the original session date plus every started review cycle. A newly due but unstarted obligation is never silently completed by finishing the old session. The existing SQL contract can complete a fully evidenced old batch while retaining such new obligations. No migration was used to redefine that approved rule. MVD/review-only still require their established same-session-date qualification.

The protected historical learner account was not used for testing. Preservation is verified with synthetic SQL/upgrade fixtures, canonical row comparisons and unchanged migration/code hashes, not by editing or resetting real learner evidence.

## Verification

| Command | Actual result |
| --- | --- |
| `npm test` | 128 passed, 0 failed/skipped; includes seven new workflow/recovery/bounded-draft/SQL cases and all prior regressions. |
| `npm run test:concurrency` | 43 passed, 0 failed/skipped; includes native two-connection acquisition/last-slot/stale-version and first quick-recall races. |
| `npm run test:database:local` | 1 passed, 0 failed/skipped; actual local Supabase roles, zero strict SQL-lint warnings/errors in its own disposable database. |
| Focused wizard runtime (before the final added closed-draft case) | 9 passed, 0 failed/skipped, including parent; real Auth/API/browser and all accepted migrations. |
| `npm run test:runtime` | Final combined run: 46 passed, 0 failed/skipped (14 Day 0, 10 dashboard/review/MVD, 12 Day +7, 10 wizard, including parent tests). |
| `npm run eval:offline` | 40/40 software-contract cases passed; zero human-reviewed labels, educational quality not run. |
| `npm run lint` | Passed with zero warnings after removing an unused test import. |
| `npm run typecheck` | Passed; the production build also passed TypeScript on the final source. |
| `npm run build` | Passed with the existing Turbopack configuration: compilation, TypeScript, 8/8 static pages and final optimization. Three builds passed: initial implementation, summary-count refinement, and final mock-only availability copy. No build failed or needed artifact quarantine in M6. |
| `git diff --check` | Passed, exit 0; LF/CRLF advisory messages only. |

Counts include Node parent tests. The dedicated-account Playwright `test:e2e` scenario was updated for the new regular-save handoff and pending-feedback gate, but is not run with a real account or hosted endpoint. Its behavior is exercised by the disposable authenticated runtime suites; no separate E2E pass/skip is claimed.

### Coverage and failures retained

The new SQL tests use the actual acquisition/recall/completion functions for 1/2/3 words, preserve unrelated draft data and canonical original text, test each missing completion gate, confirm Forgot has no Day 0 remedial, and refuse closed mutation/cross-owner operations. Pure tests verify that forged presentation steps cannot skip required work and that consumed-word recovery retains unrelated metadata. Native tests prove locks and stale versions using two real connections, rather than disabled buttons.

The wizard runtime suite uses real authenticated HTTP Server Actions and SQL assertions for: full two-word completion/history; score 0/1/2 and all learner-choice alternatives; hidden notes and no early correction; reload at evaluation, second draft, accepted choice, correction-ready and recall/reveal; sign-out/in; offline paragraph/local recovery; one/three-word completion with plan two; Day +7 rejected partial production preserving Forgot/remedial; current-day review/date/consent recovery; delayed practice and original schedules; pending timeout/unknown fixtures; closed unfinished self-correction; cross-account/anonymous access; and stale two-tab writes. A delayed real Coach-read response is also tested while leaving that word, to protect against late callbacks resetting the next step.

Initial verification was not all green:

- Typecheck initially caught weak success-return shapes in the new actions; explicit return contracts fixed them. Lint caught one unused test import, removed without changing behavior.
- The first wizard runtime run had 2 passes/7 failures (six child failures plus parent). It exposed an inaccessible exact name for the part-of-speech selector, automatic departure from a revealed correction on old-word recovery, and a test expecting only the closed-row SQLSTATE when the earlier completion-evidence trigger can refuse first. Stable field names, explicit correction continuation and the assertion's unchanged-row guarantee address those findings.
- The next run had 4 passes/5 failures. Two tests incorrectly counted another word's already-revealed correction as an early leak; the read is now scoped to the current workflow. Quick recall needed a semantic named region. The later-day test checked consent before review acknowledgment had finished; it now waits for the actual gate.
- A subsequent run had 5 passes/4 failures while those browser checks were being refined. The offline test interrupted a still-saving transition before its disabled paragraph input was ready; it now waits for editability. The consent checkbox intentionally disappears when its choice opens acquisition, so its test verifies the resulting screen rather than polling a removed checkbox. An accessible quick-recall label changed during that development run; final runs use the stable **Session quick recall** label.
- The next focused run passed all nine checks. These development results are distinct from the final combined regression result above. No failed run is counted as a skip/pass, no timeout was increased in the accepted Day 0 tests, and no SQL or educational gate was weakened.
- The first combined regression run passed 44/46, including all ten wizard checks. One Day +7 case and its parent failed because that older test expected the retired `Practice completed with stored evidence` copy. It now checks the truthful `Session completed` message without restoring the false extra-activity-day claim. Its persistence, completion and historical-evaluation assertions remain intact.

Generated production CSS was checked for all five root-layout utilities (`h-full`, `min-h-full`, `flex`, `flex-col`, `antialiased`), resolved Tailwind directives, and preserved background/foreground mappings. Neither successful build required a configuration change or removal of a previous generated-output backup.

## Disposable fixtures and isolation

The accepted `disposableCoachStack` infrastructure is reused unchanged. Each runtime file creates a random `coach-m4-<24 hex>` project, new temporary configuration and volumes, independent loopback ports excluding the original application API/database ports, real local Auth and the four existing migrations. It verifies the local Docker daemon, actual schema/security RPC and empty default policy before installing finite deterministic policy only in that generated stack. The fixture marker, process-only local service credential, non-production mode and loopback checks remain mandatory.

Policy limits remain the accepted synthetic settings: 100 calls/owner/day, four attempts/stage, 10-second lease, 200-ms engine timeout, 800 output tokens and zero monetary cost/reservation. A provider key cannot switch the literal fake-provider factory to live mode. Unsupported sentences remain unavailable. SQL-only tests use explicitly synthetic contract outputs, not linguistic quality judgments.

`learningLearner` adds reusable synthetic accounts and an optional previous-day learning-draft fixture. The recovery fixture uses the accepted legacy/manual-date operation only while seeding a newly generated test stack; it does not override a production clock, disable evidence guards, edit existing learner history or reset the application database. Actual wizard writes then use the strict current-date RPC.

Cleanup targets only the generated stack and its own Next process tree, and checks its containers are absent. Temporary Next output/logs and prior quarantined backups are not source changes. The original application's schema/policy remains unapplied/disabled for Slice 03; hosted configuration is unchanged.

The final read-only Docker check showed only the six original application containers, still running, with no generated Coach containers. The original local migration registry returned only `20261114000100` and `20261114000200`; `to_regclass('public.coach_calls') is null` returned true. This verifies the existing application database was not upgraded to Slice 03 during the milestone.

## Manual acceptance using supported mock fixtures

Prerequisites: existing installed dependencies, local Docker running, free port 3002 and local CLI/process permissions. Use only the generated environment below. Do not apply migrations or enable policy on the existing application/Hosted database.

```powershell
Remove-Item Env:\COACH_DAY7_MODE, Env:\COACH_LEARNING_MODE -ErrorAction SilentlyContinue
$env:COACH_TEST_EMAIL = 'wizard-manual@example.test'
$wizardTestPassword = Read-Host 'Disposable test password (at least 8 characters)' -AsSecureString
$env:COACH_TEST_PASSWORD = [System.Net.NetworkCredential]::new('', $wizardTestPassword).Password
npm run coach:local
```

Open `http://localhost:3002`, sign in using those disposable credentials, and start a regular routine. On Friday/Saturday explicitly choose exceptional learning before starting; the resulting session must be `learning`, not an expanded review session. If a review draft exists, finish it or explicitly close it unfinished first, then start separately.

1. Keep selected count two. Observe the active stopwatch, pause it and verify it does not advance. Resume whenever actively studying. Saved operations pause the existing timer; recovery remains paused and never counts time away.
2. Enter synthetic meaning/example notes and a valid manual source URL for `analysis`. Listen/say prompt remains visible. Hide notes, write the exact first sentence below, then **Save word & continue to feedback**. The app must stay in Session. No provider call occurs until the explicit request.
3. Request test feedback (score 2, zero hints). Reload; select **No correction needed**. Reload; prepare correction; reload again **before reveal**. Only after explicit reveal should the original-preserving natural version and explanation appear. Choose **Continue after feedback**.
4. Enter `derive` and its exact first sentence below. Request feedback (score 1); type the exact supported second sentence, wait for draft sync, reload and check it survived. Save the second attempt (or explicit inability), prepare and reveal. The first grade and first sentence stay unchanged. Continue.
5. Optionally enter a paragraph. Wait for **Draft synced**, reload or sign out/in, and verify the paragraph. Explicit save/continue or skip leads to quick recall. A paragraph is not required.
6. Recall each target mentally. Choose Remembered or Forgot, reveal meaning, then explicitly acknowledge. Reload between those stages: no repeated first-choice screen or mutable result should appear. A checked Forgot can finish without scheduling a remedial.
7. Inspect planned two versus actual two, active time, review counts, practice dates and upcoming schedules. Click **Finish Session**. Reload/sign out/in and open **Learning evidence & summary · read-only** in Session history. Check optional paragraph and all evidence; My Words still supports standalone follow-up.

| Target | Exact independent first sentence | Mock learner path |
| --- | --- | --- |
| analysis | `My analysis explains the weekly results.` | Score 2; **No correction needed** or explicit inability. |
| derive | `We derive our estimate of last month's measurements.` | Score 1; second `We derive our estimate from last month's measurements.` or explicit inability. |
| policy | `The team discussed its plans yesterday.` | Score 0; second `The team discussed its policy yesterday.` or explicit inability. |

These are synthetic software fixtures, not human-adjudicated grades or a verified AWL sequence. The approved live learning source/order is not redefined by this test catalog. Unknown first/second sentences do not receive a guessed result. Use a new generated learner/stack for another independent fixture; immutable existing words/choices cannot be edited to change cases.

Manual-acceptance correction: the finite catalog also supports `Analysis`/`ANALYSIS`, `Derive`/`DERIVE` and `Policy`/`POLICY` as target spellings. First and second sentences still match exactly, including capitalization and whitespace. Targets and original evidence are never rewritten. Arbitrary mixed-case spellings are not added. See [the focused investigation](Vertical_Slice_03_Day0_Mock_Case_Fix_Report.md) for the reproduced failure and verification.

Repeat with selected count one and paragraph skipped, then count three using all three fixtures. The plan must remain two in both histories. Try reducing below saved count or double-submitting in separate tabs: invalid count/stale version must fail without replacing evidence. For an outage, use `analysis` with `This synthetic analysis tests timeout.` or an unsupported original sentence. Its source must survive reload; Finish must remain unavailable/denied. Close unfinished to retain evidence without pretending completion.

For reproducible later-day recovery, stop the helper with Ctrl+C, choose fresh disposable credentials, then:

```powershell
$env:COACH_LEARNING_MODE = 'recovery'
npm run coach:local
```

This creates a synthetic previous-day regular draft with saved `analysis`, an unsaved `derive` sentence and a preserved optional paragraph. Resume paused, finish the saved word's Coach, complete the now-due +1 review before acquiring the second word, provide current-day exceptional consent when applicable, and explicitly confirm today's date for the unsaved word. Finish feedback and recall. Analysis must be labeled `delayed_session_practice`; derive keeps its actual new learning day; original session/word dates and milestone offsets remain unchanged. Finish records its actual date/timezone. No retrospective activity award is created.

The existing `COACH_DAY7_MODE` helper modes remain available separately for accepted Milestone 5 review tests; they cannot be combined with learning recovery mode. Stop each helper using Ctrl+C. It removes only its generated stack/server. Never use reset or `supabase stop --all`. Clear test variables afterward:

```powershell
Remove-Item Env:\COACH_TEST_EMAIL, Env:\COACH_TEST_PASSWORD, Env:\COACH_LEARNING_MODE -ErrorAction SilentlyContinue
Remove-Variable wizardTestPassword
```

## Exact changed files relative to accepted Milestone 5

New files:

- `docs/Vertical_Slice_03_Milestone_06_Implementation_Report.md`
- `src/features/learning/actions.ts`
- `src/features/learning/contracts.ts`
- `src/features/learning/repository.ts`
- `src/features/learning/summary.tsx`
- `src/features/learning/wizard.tsx`
- `src/features/learning/workflow.ts`
- `tests/helpers/learning-fixtures.mjs`
- `tests/learning.test.mjs`
- `tests/runtime/learning.test.mjs`

Modified files:

- `scripts/coach-local.mjs`
- `src/app/actions.ts`
- `src/app/page.tsx` (availability copy only; makes the mock-only wizard status explicit)
- `src/app/session/page.tsx`
- `src/components/session-editor.tsx`
- `src/components/session-history.tsx`
- `src/features/coach/panel.tsx`
- `src/lib/model.ts`
- `tests/concurrency/postgres.test.mjs`
- `tests/runtime/coach.test.mjs`
- `tests/runtime/day7.test.mjs`
- `tests/e2e/slice.spec.ts`

The preflight snapshot contains 120 existing tracked/untracked source files, including accepted uncommitted M1–M5 work. The list above is the M6 delta, not cumulative `git status` since HEAD: 12 modified files, 10 new files, no removals. All 25 specifically protected files checked were unchanged, including every migration, the engine, Coach actions/service/repository/catalog/configuration, dependency/package/configuration/CSS files and the comparison algorithm. No source from previously accepted work was reset or discarded.

## Limits and review gate

This is mock-only software integration. Educational quality, independently reviewed golden labels, real provider/model/budget/timeouts/privacy settings and live evaluation remain unapproved/not run. Unknown fixtures cannot finish mandatory feedback; preserve pending work or explicitly close incomplete. No background worker, automatic provider retry or retrospective activity system was added.

The existing first-successful-evidence, conservative budgets and at-most-one accepted result guarantees do not promise exactly-once external charging for a future live provider. Browser locks help the editing experience; database constraints/version checks remain authoritative across independent browser contexts.

The original application database still needs separately authorized Slice 03 rollout before running the new RPC-dependent source against it. Manual acceptance uses the disposable helper, not the original database. Hosted release, Git actions, metrics/exports, live quality gates and Milestone 7 remain separate approvals.

No known functional blocker remains within the tested, finite mock-only M6 scope. This is ready for product-owner manual acceptance, not a claim of live linguistic quality or production deployment readiness. No qualifying new Next.js framework feedback issue arose; the observed development failures were application/accessibility or assertion/synchronization issues, and the production builds succeeded.

No live/paid provider call, provider installation, hosted deployment/mutation, existing application database reset, migration edit, Git commit or push occurred. Stop after Milestone 6 and await manual review.
