# Codex Implementation Kickoff — Vertical Slice 04
## Progress & Analytics

**Date:** 3 December 2026  
**Status:** Draft for owner kickoff approval; product decisions S04-D01–D06 approved.  
**Authorization:** Requirements and kickoff preparation only. This document is not an implementation or operational authorization. Obtain owner kickoff approval, separately authorized documentation Git checkpoint, and implementation authorization before execution.

## 1. Objective, sources and baseline

Deliver a usable authenticated My Progress page, accurate deterministic metrics, a 14-day pilot report and explicit next-plan adoption. Preserve accepted learning, review and Coach behavior. Exports and remaining Slice 05 work are excluded.

Read the latest `English_Vocabulary_Habit_Project_State.md`, `English_Vocabulary_Habit_App_MVP_Approved_v1.0.md` (§§7, 10, 12), `English_Vocabulary_Habit_Routine_v1.1_EN.md` (§§2–8), relevant Slice 01–03 kickoffs, `Vertical_Slice_03_Product_Architecture_Decisions.md` (particularly D02–D09 and calendar/completion rules), `Vertical_Slice_03_Retrospective_and_Lessons_Learned.md`, and repository instructions. Apply the owner-approved Slice 04 Development Working Agreement. Later explicit decisions supersede only affected earlier rules. The routine remains approved despite its historical draft heading.

Reported accepted baseline: `master` / `origin/master` at `e6a03bba32f61946b5c3d8d57f3ca4cc529c41a4`, Slice 03, Maintenance 01 and DD-004 closed. Verify actual candidate and status; the documentation checkpoint may legitimately advance HEAD. Hosted Supabase is the sole operational database; local Next.js via `npm run dev` at `http://localhost:3000`, existing managed launcher, one everyday editable `.env.local` with non-secret settings and encrypted-custody locator; preserve owner-only DPAPI credential protection and existing guards. No original Local archive transfer or use as a test target.

## 2. Approved product decisions

### S04-D01 — Explicit Pilot Start

- The genuine pilot starts only by the owner explicitly selecting `Start 14-Day Pilot` after application development and the separately approved clean-data transition. No real activation during this task.
- Persist the start date; 14 consecutive learner-local calendar days including the start date (end = start + 13 calendar days). Sunday start is preferred, not required. Two words on Sunday–Thursday, Friday/Saturday review-only except existing approved exceptions; 20-word target, starting AWL Sublist 1 from `analysis`, `approach` after the clean transition. Preserve the approved schedule and flexible one-off quantity.
- Show not-started/active/ended truthfully; no automatic start, extension, duplicate activation or reset. Starting alone is not an active learning day. Preserve scheduled reviews beyond the pilot. D02 supersedes the earlier proposed pre-start empty-only display.

### S04-D02 — Development Simulation & Clean Learning Start

- Existing Hosted development/acceptance learning records may participate in ordinary metric calculations during development, subject to metric-specific eligibility. Clearly label pre-pilot results as Development Preview, not genuine pilot results; do not invent a real pilot start or final report.
- Use the same calculation logic before and after the genuine start; no dedicated technical/genuine classification metadata, separate developer mode or classification infrastructure. This is an explicit amendment of the earlier proposed separation mechanism, not permission to misrepresent simulation as genuine learning.
- After Slices 04 and 05, remove development/test learning data only through separately scoped, approved and verified transition; preserve Auth, required configuration, migrations, protected archives and required evidence. No deletion or activation now. No original Local data import. Existing mock provenance remains distinct; do not represent mock scores as official genuine assessments.
- Existing records and read-only owner acceptance are preferred for Hosted preview. Automated synthetic writes remain isolated from Hosted and the original Local archive. No new Hosted test writes or AI calls authorized here.

### S04-D03 — Session & Activity Attribution

- Coverage counts unique words with saved meaning, source example and independent first sentence even if AI feedback or recall is incomplete. Coverage is not mastery or session completion. Distinguish planned, selected and actual counts; retain existing completion predicates.
- Count distinct local dates with qualifying recorded learning activity, including qualifying work in incomplete sessions, checked retrieval/review (including eligible extra retrieval), and completed qualifying MVD. Opening the app, empty draft, provider callback/retry or Finish alone does not qualify. Do not award a day solely for a partially satisfied MVD predicate. Preserve original session and word learning dates, schedules and actual action dates; a resumed session can contribute qualifying activity on multiple days while remaining one session. Do not reconstruct unknown historical timezone/date evidence or reopen closed incomplete history.
- Average active study time = total active minutes of eligible completed sessions / count of those sessions. Separate learning, review-only and MVD averages; exclude paused/interruption time and incomplete sessions. Use authoritative timing evidence, not elapsed wall time. Preserve existing timer and session rules.

### S04-D04 — Fixed Pilot Report

- Final report reflects evidence through the end of learner-local Day 14. Late completions before cutoff count and are labeled late; due but incomplete at cutoff stay outstanding in that report; not-yet-due obligations are excluded. After-cutoff completions and accepted assessments contribute to ongoing progress, not the fixed report. Do not freeze reviews or ongoing learning.
- Prefer deriving the fixed result from authoritative historical timestamps and immutable evidence rather than storing duplicate snapshots. If existing data cannot reproduce a stable as-of report, explain the gap and obtain a material design decision before proceeding. Do not infer missing timestamps or retroactively change original records.

### S04-D05 — Assessment Integrity

- Use eligible first accepted Day +7 scores only. Combine across AI models, preserve actual model/provider and available rubric/prompt/schema/acceptance provenance; accurately identify mixed or unknown sources. No attribution of old scores to current configuration.
- Unscored submissions are excluded from numerator and denominator and counted separately; distinguish missing production evidence from submitted-but-unscored. Day 0 scores and immediate recall remain separate. Historical copy-check annotations do not automatically alter eligibility or original score. Preserve existing Day +7 independence, reveal, acknowledgment and review completion gates; AI outage does not itself prevent otherwise valid review completion.
- No new AI generation, regrading, disputes, prompt/model changes or quality validation. Results are AI-based indicators, not independent proof of mastery; formal educational quality remains deferred.

### S04-D06 — Explicit Plan Adoption

- At completion of the pilot, use the fixed report and owner judgment of manageable time and evidence sufficiency. Approved guidelines: +7 recall >=80%, +7 production >=70%, scheduled review completion >=80%, consistency >=12/14, manageable time. These are experimental guidelines, not scientific guarantees. Show sample sizes and caution for small/late samples; do not invent a numerical minimum sample requirement.
- If all guidelines are met and the owner considers time manageable and evidence sufficient, suggest considering three words per learning day (15/week). Known unmet guidelines suggest staying at two; uncertain/insufficient evidence or unresolved time judgment suggests reviewing results. No automatic change. Missing denominators cannot be treated as passing. The exact wording/precedence of overlapping uncertainty and failed criteria should remain consistent with the approved discussion (review results if uncertain).
- Offer explicit `Adopt`, `Stay at 2`, and `Review Results`. Adopt persists the new plan; Stay at 2 records the choice without changing quantity; Review Results leaves the plan unchanged. Preserve the original pilot plan/target and report, decision/effective date and previous/new plan relationship. New plan effective on the next learner-local calendar day; do not alter an already-started session or historical plans. Dashboard and default quantity use the effective plan; existing one-off session choices and scheduled reviews remain intact. Reuse current plan persistence wherever sufficient; protect duplicate/conflicting submissions.

## 3. Measurement and UI contract

Use metric-specific eligible evidence and authoritative relationships. Technical preview and genuine report share calculation rules, not claims about the purpose of their data. In preview, show available ongoing totals, not a fabricated 14-day pilot; pilot-only values without a genuine window must be clearly unavailable or explicitly illustrative, not invented.

| Metric | Calculation and display |
| --- | --- |
| Coverage | Unique qualifying learned words; daily/weekly actual vs planned; pilot actual vs 20. Never label coverage as mastery. |
| Retention +1 and +7 | Separate correct immutable first recalls / completed eligible milestone recall tests × 100. Show completed/due, sample size and late count; exclude Day 0, delayed-session practice, remedial-only and Extra Practice. Shared attempts must be attributed to the actual milestone without double counting. |
| Production +7 | Eligible first independent sentences rated 2 / eligible completed scored Day +7 tests × 100. Show scored count, score-2 count, other scored count, unscored and missing separately; Day 0 separate. |
| Review completion | Completed scheduled milestone obligations / scheduled milestone obligations due by report date × 100; count each obligation once; display completed, late, outstanding; exclude remedial and extra obligations. |
| Time | D03 completed-session averages, separately by type; active minutes only. |
| Consistency | Distinct qualifying active dates within pilot / 14 × 100; active-day calendar, count and target 12/14. |
| Streak | Consecutive qualifying learner-local calendar dates, one increment per date. |

No denominator means N/A / Not enough data, never fabricated zero or 100%. Recent words not yet eligible are not failures; Forgot, missing, outstanding and late are distinct. Preserve existing +1/+3/+7/+14/+30 schedule and Day 0 distinction. Report shows date range, target/actual, calendar/streak, agreed metrics with denominators, late/backlog, time and cautious recommendation. Ongoing progress continues after Day 14. No PDF/Excel export in this slice.

## 4. Implementation approach and inspection gates

After authorization, combine relevant inspection, implementation, tests, debugging and quality checks into one bounded task wherever practical. Keep the Next.js/TypeScript modular monolith; reuse authenticated server-side data access, components, services and plan storage. Prefer pure deterministic calculations separated from rendering and read-only analytics; writes only for approved pilot/plan actions. Avoid extra services, dependencies, duplicated storage, schedulers, AI or environment adapters.

Inspect actual repository, migrations, current query shapes and existing tests before selecting implementation. Trace each metric from authoritative records to UI, including keys, cardinality, nullability, combined obligations, first evidence, completion predicates, actual dates/timezones, active intervals, assessment acceptance timestamps, provenance and current plan. Verify ownership/RLS and server-side mutation boundaries. Do not assume proposed table names are actual fields. Historical reports are not live inspection.

Resolve ordinary implementation details independently. Stop for material missing evidence or ambiguous policy (e.g., incomplete recall versus completed recall-test predicate, session time attribution across the cutoff when timestamps are insufficient, current streak boundary if existing rules do not settle it, pilot timezone changes, or how to safely prevent premature activation). Report concrete evidence and smallest alternatives; do not silently create new product semantics. Additional persistence only when required; if justified, use additive versioned migrations without editing applied files. No existing database mutation without explicit authorization.

Check access prerequisites early. For permission/credential/owner-only blockers, perform brief bounded diagnosis, then state exact blocker, target, why owner intervention is required, minimum safe manual steps, non-secret confirmation and resume point. Continue independent safe work. No secret hunting, repeated denied attempts, workaround roles, privilege escalation or bypasses. Ordinary coding/debugging belongs to Codex.

## 5. Acceptance and proportionate verification

Use hand-calculated synthetic fixtures with independent expected results, not expected values copied from implementation. Exercise empty, singleton/null and multiple relations at the actual query boundary. Relevant unit and authenticated runtime/DB tests, plus focused browser coverage where justified:

1. Pre-pilot preview displays available simulated records truthfully; no automatic genuine activation or fabricated scores. No classification infrastructure introduced.
2. Explicit pilot start persists across reload, calculates 14 local days correctly, rejects duplicate activation, does not create an active day; missed days do not extend it.
3. Coverage counts unique qualifying words including incomplete AI/recall cases; incomplete work does not become a completed session. Planned/selected/actual stay distinct.
4. Separate +1/+7 retention counts correct first attempts and displays denominators, due/completed and late; excludes immediate, remedial-only and extra practice. Shared/duplicate joins cannot inflate results.
5. Production counts eligible accepted first scores; missing, unscored, zero, mixed provenance and no denominator behave correctly. No regrade or AI call.
6. Review completion counts each due scheduled obligation once, including late completions; outstanding and future obligations handled correctly.
7. Distinct active dates, qualifying MVD, eligible retrieval, same-day multiple sessions, cross-midnight continuation and non-qualifying callbacks/empty sessions handled correctly. Preserve immutable dates and evidence.
8. Time excludes pause/interruption and incomplete sessions; averages by type and empty-category N/A. No fabricated historical time.
9. Final pilot cutoff remains stable after late completions/assessments; ongoing progress updates. Future reviews still due on original dates.
10. Recommendation handles thresholds, insufficient evidence, manageable time and explicit choices. Adopt persists next-day effective plan and preserves prior session/default history; Stay and Review Results do not silently advance. Reload and conflicting submission behavior verified.
11. Owner-scoped authenticated reads and authorized writes; anonymous/other-owner access denied. No private learner data or secrets exposed. No read-only view mutates history.
12. Usable My Progress journey and relevant affected Home/session default behavior. Existing accepted Coach/review gates remain intact; rerun their tests only when change impact warrants.

Verify test/build targets before execution. Use existing isolated E2E wrapper where applicable; direct unverified Playwright stays fail-closed. Disposable synthetic DB only when necessary; no real Hosted/original Local synthetic writes, no real port 3000 reuse, no live AI or provider transport. Preserve runtime, build outputs/generated type references, unique run directories and non-overwriting artifact paths; use safe conventional temporary paths. If migration needed, verify disposable fresh install/upgrade, strict schema lint, applicable roles/RLS/integrity and preservation. Run affected lint, typecheck, production build and diff/whitespace checks. Retain relevant earlier passing evidence explicitly; broaden regression only for demonstrated impact. Do not disable guards to get a passing result.

## 6. Deliverables, gates and closure

Provide one concise implementation report: actual changed paths, relevant source/schema excerpts, migration impact, exact commands/exit codes and pass/fail/skip/not-run counts, new versus retained evidence, confirmed defects versus hypotheses, acceptance mapping, limitations, run instructions and owner manual acceptance steps. Track the approved 16-step lifecycle as done/partial/pending/blocked/N/A with reasons, not sixteen mandatory separate tasks.

Keep product approval, implementation, local/disposable verification, owner functional acceptance, Git, Hosted release and closure distinct. Prefer owner-assisted read-only Hosted acceptance of Progress preview using existing records; test activation/adoption on isolated fixtures, not the real pilot. If schema changes are needed, complete applicable pre-release software checks, target/history/TLS/permissions, read-only baseline, proportionate recovery assessment and dry run; obtain separate migration approval and verify versions/RLS/integrity/Auth and affected Hosted journeys afterward. No migration means migration gate N/A, not automatic release acceptance. Preserve existing recovery evidence and accepted limits; no comprehensive recovery/hardening expansion.

Inspect cleanup scope and dependencies before release, classify required/reusable/historical/regenerable/obsolete artifacts; get explicit approval before removal, preserve required evidence and retest affected behavior. Review content/secrets and exact staging before separately authorized Git commit/push; verify actual final status. No dependency changes, credential rotation, live AI, paid calls, deployment, real-data deletion, environment consolidation or unrelated maintenance without explicit authorization. Stop at genuine security/integrity incidents or new material decisions; report and obtain disposition, never waive missing evidence silently.

After reviewed material results and owner acceptance, supply concise English handoff to Chat 00 via owner; no assumed synchronization. Freeze accepted features at closure. Slice 05 requires separate progression approval.

## 7. Current open boundaries

Actual source/schema, data availability, access and runtime state have not been independently inspected for Slice 04. No new tests, implementation, Git operations, migrations, activation or deletion have occurred in this requirements discussion. The exact later clean-data scope and execution remain unapproved. Educational AI quality remains unverified and deferred. Kickoff approval is the next gate, followed by separate authorization for documentation Git checkpoint (`docs/Codex_Vertical_Slice_04_Kickoff.md`) before implementation authorization.
