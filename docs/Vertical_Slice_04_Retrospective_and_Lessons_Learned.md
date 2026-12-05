# Vertical Slice 04 — Retrospective and Lessons Learned

**Project:** English Vocabulary Habit — Progress & Analytics  
**Date:** 5 December 2026  
**Status:** Owner-approved on 5 December 2026; functional release accepted; final evidence review complete; documentation Git and formal closure pending.  
**Purpose:** Learn from delivery, not repeat the implementation report or authorize further work.

## 1. Executive summary

Slice 04 delivered deterministic progress analytics, a fixed 14-day pilot report and explicit owner-controlled plan adoption. The genuine pilot remains disabled; Development Preview uses existing development records rather than introducing a separate classification system. The implementation was committed and pushed, its additive migration applied once to Hosted, and the owner confirmed all eight read-only browser acceptance checks. No genuine pilot, plan adoption, synthetic Hosted writes or new live AI calls were authorized or reported during this slice's verification and release.

The delivery is functionally accepted within the approved scope. Final evidence disposition is complete with retention in existing locations. Formal closure still requires owner review of the two-file documentation checkpoint, separately authorized Git execution and canonical State consolidation. The historical activity-date limitation remains accepted, not repaired by invented backfill.

The main process lesson is to choose task boundaries around meaningful deliverables. A consolidated implementation was useful for interconnected analytics and persistence; focused follow-ups were useful for presentation and a clarified product rule. Neither approach alone guarantees correctness or efficiency. The owner approved Hybrid Deliverable-Based Development on 5 December 2026 as a refinement of the existing working methodology.

## 2. Evidence basis and reading rules

Reviewed project sources: `English_Vocabulary_Habit_Project_State.md` (mounted version ends at the Slice 04 kickoff documentation checkpoint), approved MVP v1.0, Routine v1.1 EN, `Codex_Vertical_Slice_04_Kickoff.md`, and `Vertical_Slice_03_Retrospective_and_Lessons_Learned.md`, especially sections 4–6 and 8–10. Later explicit approvals in Chat 04 supersede only affected earlier rules.

Slice 04 evidence: `Vertical_Slice_04_Implementation_Report.md` (including 4 December addendum), `Vertical_Slice_04_Progress_UI_Correction_Report.md`, owner-supplied adoption/preflight/cleanup reports, Git command outputs and Hosted release report with `final-release-summary.json`, plus the owner's 5 December acceptance confirmation. The reviewed migration was `20261203000100_slice04_progress.sql`. Evidence references below identify the original reported artifacts. The dated closure updates in section 9 separately record subsequent local read-only inspection; the original preparation did not independently access the owner's computer.

This retrospective is an analysis of supplied evidence, not a new execution report. No repository, database, browser or test operations were independently performed for its preparation. No complete time, cost, token or comparable complexity dataset exists. Distinguish confirmed defects, plausible causes, accepted limitations and proposed improvements. Do not add overlapping test counts.

## 3. Delivery journey and accepted product decisions

| Phase | Result and lesson |
| --- | --- |
| Requirements and kickoff, 3 December | D01–D06 approved; kickoff separately committed at `e82329d9065c67694b1922798f5cd35bddb11a86`. Explicit product boundaries reduced unnecessary infrastructure. |
| Consolidated implementation | Source/schema inspection identified four decisions requiring owner clarification: streak anchor, pinned pilot timezone, completed-session time cutoff and default-off activation control. Clarifying these during inspection was preferable to guessing. |
| Initial verification | Core analytics, persistence and isolated workflows passed selected tests. Historical actual word-save dates were unavailable; truthful disclosure and future dated-save capture were accepted. |
| UI correction, 4 December | Owner review revealed poor presentation despite earlier functional checks. Focused responsive correction preserved the calculator and evidence rules. |
| D06 correction | Owner clarified that numerical thresholds advise, not authorize, adoption. UI and server action restrictions were removed; the already-compatible RPC was unchanged. |
| Final integrated verification | Current combined source, affected tests, build and migration integrity verified; previous relevant evidence reused. |
| Scoped cleanup | Initial deletion gate stopped on nested logs and incomplete manifest summaries. Owner-assisted check and corrected aggregation enabled six-copy cleanup. Twelve copies retained by approval. |
| Git, 5 December | Exact 39-file manifest committed and pushed; local, tracking and actual remote references matched. |
| Hosted release | Initial preservation gate stopped when two owner documents were absent. Owner-confirmed disposition resolved it. Current preflight, fresh baseline, dry run, single migration application and 91 final read-only checks succeeded. |
| Owner acceptance | All eight read-only browser checks confirmed by owner. Automated browser verification did not resume; Hosted write journeys intentionally not run. |

### Product rules to preserve

- D01: explicit genuine start; 14 consecutive learner-local dates, pinned validated timezone, 20-word target, two new words on Sunday–Thursday, Friday/Saturday review-only, no automatic extension. Scheduled reviews continue afterward.
- D02: one calculator for Development Preview and genuine learning; no permanent technical/genuine classifier. Separate approved Hosted data transition after Slices 04/05 and before genuine activation; no original Local transfer.
- D03: coverage is unique saved words with meaning, source example and independent first sentence, not mastery or completion. Actual qualifying activity may occur in incomplete sessions; app opening, callbacks or Finish alone do not count. Streak anchors today if active, otherwise yesterday, resets after a full missed date. Separate completed learning/review-only/MVD active-time averages; exclude pauses. Pilot time counts full saved intervals of sessions begun within and completed before cutoff.
- D04: fixed exclusive next-midnight cutoff after Day 14; eligible late completions before cutoff count as late, outstanding due obligations remain visible, later evidence updates ongoing progress only.
- D05: separate +1/+7 first-recall rates, scheduled obligation completion, eligible accepted first +7 scores (score 2 / scored); missing and unscored separate, mock excluded from official AI measures, Day 0 separate, no regrading or fabricated provenance. N/A for absent denominators. Scores are educational indicators, not validated mastery.
- D06: numerical recommendations (+7 recall 80%, production 70%, review completion 80%, 12/14 active dates) are advisory. Uncertainty and manageable-time/sufficient-evidence judgments remain visible. Explicit Adopt/Stay/Review Results; adoption requires affirmative judgments and a completed owned pilot, effective next local day, immutable decision history. No numerical veto or automatic plan change.
- Operational activation remains server-enforced default-off. Zero pilots and effective quantity two confirmed at release. Separate enablement approval remains necessary.

## 4. Critical review and practical prevention

| Issue | Evidence and consequence | Prevention proposed |
| --- | --- | --- |
| Metric semantics and missing dates | Historical word saves lack immutable actual-action date/timezone. Coverage remains valid; historical activity may be incomplete. Acceptance criterion 7 was partial for missing history, new behavior verified. | Inspect event timestamps and eligibility early. Keep unknown distinct from zero; never reconstruct unsupported evidence. |
| Recommendation versus authorization | UI and server action imposed a numerical veto; database RPC did not. Owner clarification required two application-layer corrections and six regression tests. This was an inconsistency with the clarified contract, not proof the initial implementation knowingly ignored a later decision. | Explicitly classify advisory versus mandatory rules during requirements; verify a below-threshold positive adoption case across UI, action and DB. |
| Functional tests versus visual quality | Original presentation had unwieldy layout and calendar/table issues. The generated stylesheet lacked Progress selectors; exact stale-output cause was not established. CSS Module attempt conflicted with the custom loader; prefixed ordinary CSS succeeded. | Review actual desktop/mobile screenshots early for UI-heavy work; verify computed layout and existing loader conventions. Do not redesign accepted UI without reason. |
| Historical comparison dependency | UI comparison runner depends on ignored `before-progress/`, absent from a fresh Git clone. | Preserve dependency now; document reproducibility limits. Propose portable baseline or independent layout assertions only when needed, not as a release blocker. |
| Runtime preservation claim | Whole-output equality failed: 19 cache files disappeared, three metadata/trace files changed. 349 non-cache files, daily config and generated declaration preserved. Existing runtime predated task; exact writer unknown. | Fingerprint meaningful protected inputs separately from actively maintained cache. Keep unique outputs and avoid claiming full equality after a failed comparison. |
| Cleanup inventory granularity | Twelve disposable copies included required development logs. Four junctions were safely unlinked in six-copy cleanup; dependency metadata for 27,874 files unchanged. | Identify nested evidence and reparse points before approval. Keep exact path allowlists, preserve evidence, avoid recursive traversal into link targets. Do not delete entire run parents. |
| Cleanup tool defect and access friction | Ordered-dictionary keys were not read by Measure-Object, producing null size summaries. Later commands did not complete; cause of nonresponse unknown. Owner read-only file-length check succeeded; explicit summation fixed summaries. | Validate manifest shape and numeric fields before destructive execution. Bound diagnosis, request one minimal owner check, resume from checkpoint. Size measurement is secondary to preservation and safe path validation. |
| Release gate on owner documents | Two untracked documents intentionally removed by owner before release, but preservation instruction still expected them. Codex stopped before Hosted access; explicit disposition allowed resumption. | Communicate owner-side changes before tasks. Distinguish required runtime inputs from project documents, preserve project copies and explicitly reconcile exclusions. |
| Post-release verifier assumptions | PostgreSQL name[] returned text instead of expected array; evidence filename collision interrupted verification. Both ignored runners corrected; migration not retried. | Verify actual driver return types, use exclusive/unique evidence filenames and separate apply outcome from verifier outcome. On ambiguity inspect registry/schema before any retry. |
| Browser automation safety boundary | Computer Use could not confidently determine current URL and stopped. Operator role/JWT read simulation was not browser authentication. Owner completed all eight manual checks. | Prefer owner-assisted read-only acceptance where automation cannot safely proceed; never bypass browser safeguards or conflate simulated roles with actual login. |

## 5. What worked well

Hosted-first real-use design avoided the late Local-to-Hosted architecture redesign documented in Slice 03. Disposable isolated tests still served the legitimate purpose of safe mutation and concurrency verification. Additive versioned migration, unchanged prior migrations, owner-scoped flat paginated data access, explicit accepted-score pointers and server-enforced lifecycle guards were appropriate to the modular monolith.

The development/release distinction stayed useful: development data remained intact, activation disabled, no real plan adoption or live AI was needed. This avoided manufacturing favorable analytics or using actual learners as test fixtures.

Separate Git and migration approval gates, fresh read-only baseline, TLS/target/history checks and post-release catalog/data comparisons protected the real installation. Fail-closed cleanup and release gates prevented acting on uncertain evidence. The owner assisted with Docker availability, one PowerShell check, exact Git staging/push and browser acceptance, while Codex retained technical debugging and verification responsibilities.

## 6. Task Granularity & Deliverable-Based Development

Slice 03's retrospective documents many focused milestones, compatibility follow-ups, live AI troubleshooting, repeated verification and late environment consolidation. Slice 04 used a consolidated implementation/verification task, focused UI and adoption corrections, a combined final verification/cleanup review, scoped cleanup execution and a combined Hosted release/verification task. These are different feature types and operational contexts, not controlled experiments.

| Dimension | Slice 03 — predominantly focused milestones | Slice 04 — consolidated core plus focused follow-ups | Practical interpretation |
| --- | --- | --- | --- |
| Correctness | Small checks identified real AI/data/compatibility defects, but later integration and target changes required rework. | Core tests passed; visual issues and clarified D06 policy still needed correction. Final combined checks passed. | Neither granularity ensures correctness; cross-layer contracts and owner acceptance matter. |
| Reviewability | Smaller changes easier to discuss individually; numerous reports made current state harder to follow. | One broad implementation report supplied coherent context but was dense; focused UI/adoption reports were easier to review. | Choose bounded deliverables with concise evidence summaries. |
| Rework | Hosted compatibility, validator changes and environment consolidation added substantial distinct work. | Two focused product corrections, test-runner fixes and cleanup/release interruptions. No comparable architecture redesign reported. | Do not attribute all difference to task size; target decisions, AI uncertainty and feature complexity differ. |
| Decision timing | Some operating assumptions changed late; approvals sometimes fragmented ordinary work. | Four material rules clarified during inspection; D06 clarified after implementation; UI expectations sharpened during review. | Resolve high-impact semantics early; retain checkpoints for genuine unknowns, not every substep. |
| Efficiency | Repeated and overlapping checks documented; some were necessary after failures. | Reused 225/70 historical suites and refreshed affected checks; combined release with immediate verification. | Qualitative improvement in evidence reuse; no measured token, cost or elapsed-time savings. |
| Educational value | Smaller tasks offered more frequent explanation opportunities. | Broad task exposed integrated architecture; focused corrections and owner explanations aided understanding. | Separate lessons from release gates; teach one concept at a time using actual excerpts. |

### Owner-approved working method — 5 December 2026

Use a hybrid, deliverable-based approach. Before a material task discuss goal, scope, expected artifact, affected tests, approval/checkpoints, stop conditions, tradeoffs and learning opportunity. Consolidate tightly coupled safe work; split when a material product decision is unresolved, a high-risk mutation needs authorization, owner-visible design deserves review, or a meaningful independently reviewable deliverable exists. Do not convert the 16 lifecycle gates into 16 mandatory prompts. For a larger task, require early source inspection and a material-decision stop, plus an early visual review when presentation is central. Prefer focused corrections after a proven problem. Retain final integrated verification and separate real mutation approvals. The owner approved this Hybrid Deliverable-Based Development refinement on 5 December 2026. It refines the existing methodology without introducing new product requirements or treating every lifecycle gate as a separate task.

## 7. Verification and release anchors

| Evidence | Outcome / scope |
| --- | --- |
| Original implementation | 225/225 unit/database and 70/70 native/concurrency; earlier candidate limits documented. Later 23/23 focused, 4/4 Progress browser, 2/2 inherited browser; not additive unique coverage. |
| UI correction | 7/7 responsive checks, four widths (1440/768/390/320); synthetic comparison, no Hosted browser test. |
| D06 correction | 6 new tests and 14 existing tests passed; scoped ESLint/TypeScript passed. |
| Final integrated candidate | 20 calculation/adoption, 4 authenticated isolated workflow, 7 responsive checks passed; schema lint zero findings; scoped ESLint/TypeScript/diff checks passed; isolated build 10/10 pages. Below-threshold adoption tested with synthetic 0% production. |
| Hosted release | Current preflight/dry run exit 0; migration applied once exit 0, no retry. Final read-only verifier 91 passed, zero failed. Two earlier verifier interruptions retained. |
| Owner Hosted acceptance | 8/8 read-only checks confirmed 5 December: Progress/reload, preview, distinct indicators, historical disclosure, disabled activation, two-word plan, session history and saved words. |

**Git:** `master`, commit `00b8ae215b1c48f81b07fc86088dcb02e5d8440f`, parent `e82329d9065c67694b1922798f5cd35bddb11a86`; 39 files, 2179 insertions, 21 deletions. Push and remote equality confirmed by owner. Final release report records clean tree/index. Two excluded owner documents intentionally removed locally with approved disposition; project copies retained.

**Migration:** `supabase/migrations/20261203000100_slice04_progress.sql`, SHA-256 `0B982C55BDE999D8B4949987D25BB6D065CC95D491ED8BA6707EF3613F213E4F`. Five prior versions preserved: 20261114000100, 20261114000200, 20261120000100, 20261120000200, 20261127000100; sixth 20261203000100 applied. Hosted PostgreSQL 17.11, target/TLS/operator checks passed. New columns/table/constraints, three triggers, nine function definitions and relevant ownership/grants/RLS verified. Original-column comparisons across eleven learner/evidence tables matched; Auth, configuration, schedules and dispatch preserved. Zero pilots, activation disabled, effective words two.

## 8. Accepted limitations and deferred matters

Historical actual action dates cannot be backfilled truthfully. Live cache comparison was incomplete; initial intermittent activation failure and stale stylesheet cause not independently isolated. UI comparison baseline is ignored. Sensitive-content checks were limited. Recovery snapshot dated 29 November excludes subsequent changes; fresh integrity baseline is not a backup. Pooler enforcement of requested startup lock/statement limits was not independently established; observed server statement limit two minutes and client bound 180 seconds. Operator reads are not browser login; browser automation stopped, owner manual acceptance supplied instead. Hosted write journeys intentionally not run. Software correctness does not establish educational AI accuracy; retain existing deferred quality decision (DD-003 per Slice 03 retrospective corrected register; do not change register IDs or reopen without approval). No new formal quality, public hosting, production hardening or recovery work is authorized. Slice 05 exports and other approved remaining MVP scope are separate; no progression authorization implied.

## 9. Final closure review and accepted evidence disposition

Completed approved cleanup: six exact quality/build copies removed, 329,097,054 logical bytes (313.85 MiB), physical reclamation unmeasured; four junction entries unlinked without traversal. Twelve log-containing copies retained by explicit owner approval. All 39 files, six migrations, required evidence and verification inputs preserved per post-cleanup report. No reason to reopen this completed scope.

| Evidence or artifact | Classification, disposition and remaining gate |
| --- | --- |
| Existing implementation/UI reports, approved kickoff, reusable tests and migration | Required/reusable. Preserve approved inputs; append only the authorized release/acceptance section to the implementation report. UI report, kickoff, tests and migration remain unchanged. |
| `.compatibility-verification/progress-ui-20261203T215506Z-9174dc7c/before-progress/`, its baseline manifest, retained twelve copies, historical/final logs and synthetic fixtures | Required/reusable comparison input and historical evidence. All twelve copies remain; nested logs prevent treating them as disposable. The UI runner explicitly requires the historical renderer. Keep ignored/private in place; loss would impair evidence or reproducibility. |
| `.compatibility-verification/cleanup-exec-b446f16f61574a46a3bb9198c2fdfcbf/` | Required cleanup/preservation proof, including `resume-result.json`; current local checks confirm six removed copies remain absent and twelve retained copies exist. Keep ignored; do not rerun destructive runners. |
| `.compatibility-verification/slice04-release-gate-1796463628804-979e7492-2b40-48bd-9099-84cc4e5cbceb.json` | Historical evidence. Keep ignored and unchanged: the blocked gate preceded explicit owner approval of the two local document removals. |
| `.compatibility-verification/slice04-release-20261205-operator/` including `final-release-summary.json` and five ignored release runners | Required audit evidence, not normal runtime/build/test dependencies. All six files exist; some runners can mutate Hosted and require private custody. Keep ignored without execution. Preserve the summary's historical pending-acceptance status; subsequent owner acceptance is recorded in the release addendum. |
| Protected release evidence and prior recovery material (external custody; locators omitted) | Required private evidence. Local inspection confirmed 31 current release files, relevant recovery records and the encrypted package remain accessible. Keep in existing private custody; no new recovery or Hosted verification was performed. Never commit or disclose private locators/payloads. |
| This retrospective and the final release/acceptance addendum to the existing implementation report | Owner-approved retrospective; authorized two-file documentation checkpoint prepared. Owner review and separate Git authorization remain pending. No additional standalone report. |
| Canonical State and Slice 03 retrospective project copies | Preserve in Project Sources; Chat 00 consolidates State. Do not recreate removed local copies automatically. |

**5 December 2026 closure inspection:** the local repository started clean on `master` at the implementation commit. All 138 inventoried log/screenshot/manifest references are accessible; 204 selected evidence/input files were fingerprinted for post-edit preservation comparison. Twelve inventoried junction targets match the real dependency directory; no link traversal, deletion or relocation occurred. Existing ignore rules exclude the verification groups; the release runners have no normal runtime/build/test references. Real dependencies and everyday output remain present, with no runtime control or cache-equality claim. The protected recovery package exists; this is not a restoration or proof of current recoverability.

Source/build portions are regenerable, but no coherent evidence-containing group was established to be obsolete or unnecessary. **Close cleanup with retention.** The implementation report's [dated release/acceptance addendum](Vertical_Slice_04_Implementation_Report.md#final-hosted-release--owner-acceptance--5-december-2026) records the reconciled evidence distinctions and limits. No new execution artifacts or duplicate report were created. Documentation Git, canonical State consolidation and explicit formal closure remain outstanding; no Hosted access, test/build replay or additional cleanup was performed.

## 10. Lifecycle closure checklist

| Gate | Status |
| --- | --- |
| 1 Requirements | Done, D01–D06 and subsequent clarifications approved. |
| 2 Kickoff and docs Git | Done. |
| 3 Inspection | Done, source/schema/impact reported. |
| 4 Migration development | Done, additive version. |
| 5 Implementation | Done. |
| 6 Relevant tests | Done. |
| 7 Disposable DB validation | Done within documented scope. |
| 8 Safe execution | Done, historical limitation accepted. |
| 9 Quality | Done, final integrated candidate checked. |
| 10 Implementation report | Done; authorized final release/acceptance addendum prepared for owner review and documentation Git. |
| 11 Owner acceptance | Done within approved scope, including UI and read-only Hosted acceptance. |
| 12 Implementation Git | Done, commit/push verified by supplied outputs. |
| 13 Hosted release | Done, applied once. |
| 14 Post-release verification | Done within authorized scope, 91 checks and eight owner checks; Hosted writes not run. |
| 15 State handoff | Pending canonical consolidation confirmation. |
| 16 Cleanup and final closure | Core cleanup accepted; final evidence inspection/disposition complete with retention. Two-file documentation checkpoint prepared; Git execution, canonical State consolidation and explicit closure pending. |

**Remaining checkpoints:** the owner approved this retrospective and the Hybrid Deliverable-Based Development refinement on 5 December 2026. Review the prepared two-file documentation manifest and message `docs(slice-04): finalize release and retrospective` before separately authorizing Git execution. Forward the accepted handoff to Chat 00 for canonical State consolidation, then confirm formal Slice 04 closure. Accepted features remain frozen. Slice 05 progression requires separate approval; no implementation, migration, activation, adoption, deletion or live AI is authorized by this checkpoint.
