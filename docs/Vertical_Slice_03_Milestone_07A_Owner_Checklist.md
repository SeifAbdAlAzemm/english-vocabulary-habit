# Slice 03 — owner manual acceptance (disposable local only)

Status: **NOT RUN by the product owner for this audit package**. Automated evidence is listed in the [audit report](Vertical_Slice_03_Milestone_07A_Audit_Report.md). Record your own name/date, browser, pass/fail and notes; no sign-off is prefilled. This checklist does not approve model quality, deployment or expense.

## One complete two-word journey

Use Docker Desktop and the existing installed dependencies. Stop any earlier `coach:local` helper with its own Ctrl+C. In a fresh PowerShell terminal:

```powershell
Remove-Item Env:\COACH_DAY7_MODE, Env:\COACH_LEARNING_MODE -ErrorAction SilentlyContinue
$env:COACH_TEST_EMAIL = 'slice03-owner@example.test'
$ownerTestPassword = Read-Host 'Choose a disposable test password' -AsSecureString
$env:COACH_TEST_PASSWORD = [System.Net.NetworkCredential]::new('', $ownerTestPassword).Password
npm run coach:local
```

Open only `http://localhost:3002` and use those synthetic credentials. The helper generates its own Auth/API/database and finite policy; do not migrate/reset the original app or Hosted database. No real API key is needed.

1. Sign in and start the regular routine. On a Friday/Saturday select exceptional learning explicitly. An existing review draft must be finished/explicitly closed before starting a **separate** learning session. Check plan **2**, selected **2** and clear mock labeling.
2. Enter target **Analysis**, a synthetic meaning/example and a valid manual source URL. Confirm the listen/say prompt and visible manual-AWL-order limitation. Hide notes; verify the meaning/example are absent while writing exactly `My analysis explains the weekly results.` Save and remain in Session.
3. Click **Request test feedback**. Expect **2 / 2**, a reason, zero hints and no correction. Reload and sign out/in: the stored assessment and first sentence must remain. Loading alone must not request another evaluation.
4. Choose **No correction needed**, then reload. Prepare the correction, then reload **before** explicit reveal. Check that the natural version/explanation are absent from the panel. Reveal explicitly; the primary version must equal the original exactly. Continue after feedback. Automated SQL/HTTP tests, rather than this visual check alone, verify protected read paths.
5. Enter **derive** with exactly `We derive our estimate of last month's measurements.` Expect score **1** and a non-answer hint. Type `We derive our estimate from last month's measurements.`, wait for draft sync and reload; recover it. Save the second attempt, prepare and reveal. No score-2 acknowledgment should be available for this word. The first score/sentence stay unchanged.
6. Enter an optional paragraph, wait for sync, reload and verify it. Pause the timer, wait, and check it stays still; resume during active study. Continue to recall. A separate one-word run may skip the paragraph and must still finish when all mandatory gates are complete.
7. For each word mentally recall meaning before choosing Remembered/Forgot. Use one of each result. Reload before reveal; the first choice cannot change. Reveal meaning, then explicitly check the answer. A checked Forgot may finish; no remedial should be created from this practice.
8. Check the summary: plan/selected/actual, real stored active time excluding pauses, checked reviews, outstanding dates and no mastery/streak/accuracy claim. Click **Finish Session**. Reload/sign out/in and inspect **Learning evidence & summary · read-only**. Check paragraph, original dates/sentences, first scores and completed recall evidence. Closed history has no edit/reopen action.

Capitalized/uppercase catalog targets are finite aliases: `Analysis`/`ANALYSIS`, `Derive`/`DERIVE`, `Policy`/`POLICY`. Sentences still match exactly, including case/whitespace. This synthetic analysis→derive journey is not a claim that the official AWL sequence changed from analysis→approach.

## Day +7 independence and recovery

Stop the helper using Ctrl+C, choose fresh disposable credentials, set `$env:COACH_DAY7_MODE='review'`, then run `npm run coach:local` again. Follow the [M5 exact fixtures](Vertical_Slice_03_Milestone_05_Implementation_Report.md):

- Submit `My analysis of the weekly results helps our team plan.` with Forgot. Expect rejection, preserved first recall/remedial, editable production and no answer reveal. Reload. A normalized copy must also fail without replacing recall.
- Submit `My analysis of the monthly results helps our team plan.`; confirm the neutral near-match warning explicitly, then reveal/check. The review can finish before AI evaluation. Request the separate Stage 1 test assessment; no second-attempt/correction operation should appear.
- On a fresh review stack use `This independent analysis tests timeout.`. Finish the valid review despite unavailable evaluation; it must stay completed and unscored. My Words must preserve the original production and dates. `completed` and `historical` helper modes separately exercise on-demand evaluation of saved records.

## Cross-midnight, failures and visual confirmation

- Fresh helper with `COACH_LEARNING_MODE='recovery'` and no Day +7 mode seeds the approved previous-day draft. Finish saved feedback, clear current reviews, confirm today's date for the unsaved word and choose today's exceptional consent where required. Later practice must say `delayed_session_practice`, retain original learning/schedule/session dates and record actual completion date. No retroactive activity award appears.
- Fresh unknown/timeout fixture: the source survives reload; no invented score or full regular completion. Explicit closure preserves unfinished read-only work.
- Automated checks cover 1/2/3 counts, all MVD paths, review-only, two contexts/stale writes, direct unauthorized SQL/RPC/HTTP, hidden correction reads, claim expiry and database completion gates. Manual review still needs to confirm wording/educational clarity, keyboard/focus order, mobile layout, readable states and whether the workflow feels usable. No comprehensive assistive-technology or multi-browser certification is implied.
- Meanings are hidden by the review/recall flow, not encrypted from their author: My Words remains an owner-accessible notebook. Timer checks demonstrate interruption handling, not proof of human attention. Mock output is not educational model-quality evidence.

Stop each helper with its own Ctrl+C; never use reset or `supabase stop --all`. Clear temporary credential/mode variables afterward. Keep any interrupted fixture project ID for exact scoped cleanup.

Owner/reviewer: __________  Date/timezone: __________  Browser/device: __________

Two-word journey: PASS / FAIL / NOT RUN  · Recovery: PASS / FAIL / NOT RUN

Reveal clarity: PASS / FAIL / NOT RUN  · Day +7 independence: PASS / FAIL / NOT RUN

Read-only history/mobile/keyboard review: PASS / FAIL / NOT RUN

Notes and unresolved product observations: __________
