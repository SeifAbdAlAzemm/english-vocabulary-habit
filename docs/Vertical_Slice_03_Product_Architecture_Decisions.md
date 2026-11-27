# Vertical Slice 03 — Product and Architecture Decisions

Date: 20 November 2026 (Africa/Cairo).

Milestone 2 authorization: the product owner subsequently approved the four-table design and §4.5 delayed-session-practice interpretation, and authorized secure persistence plus database tests only. References below to a proposed design or pending Milestone 2 approval describe the original Milestone 1 review state; that approval gate is now satisfied. Live provider configuration, application/UI work, hosted deployment and Git actions remain separately gated.

Status: D01–D09 are APPROVED by the product owner. The detailed operational rules and Milestone 2 schema below are the proposed implementation contract for review. This document is the Milestone 1 deliverable; it does not authorize application code, migrations, hosted changes, paid calls, dependency installation, commits or pushes.

## 1. Authority and amendment register

Read with these historical sources, which remain unchanged:

- [Routine v1.1](English_Vocabulary_Habit_Routine_v1.1_EN.md).
- [Approved MVP v1.0](English_Vocabulary_Habit_App_MVP_Approved_v1.0.md).
- [Slice 02 implementation report](Vertical_Slice_02_Implementation_Report.md) and [acceptance](Vertical_Slice_02_Acceptance.md).
- [Slice 03 kickoff](Codex_Vertical_Slice_03_Kickoff.md).

The owner's D01–D09 approvals are explicit Slice 03 amendments. On those subjects they supersede conflicting earlier wording, including the kickoff's unresolved-decision language. Other approved requirements and accepted Slice 01/02 invariants retain precedence over implementation suggestions. Proposed details in this document must not be represented as separately approved product decisions.

| Decision | Earlier wording affected | Amendment or clarification |
| --- | --- | --- |
| D01 | Routine §3 Step 4; MVP §4 steps 4–5; kickoff §§2, 4–5, 7, 8, 12 | Adds the persisted score-2 `No correction needed` gate alongside second attempt and explicit skip. |
| D02 | Routine §§3 Step 3, 4.4–4.5; MVP §5; kickoff §§4, 6, 12 | Defines new-submission copy rejection and historical annotation without rewriting evidence or automatically changing metrics. |
| D03 | MVP §5; kickoff §§4, 6, 12 | Selects Stage 1 only for Day +7; no second-attempt/correction requirement for its review completion. |
| D04 | Routine §3 Step 5 and §4.2; MVP §3.3; kickoff §7 step 6 | Defines the first immediate response as self-assessed Remembered/Forgot, followed by reveal and acknowledgment; no typed-meaning requirement. |
| D05 | Routine §§4.5, 5C–D, 6; MVP §§3.1, 7; Slice 02 report “Limits”; kickoff §§5, 7, 12 | Preserves identity dates and adds explicit actual-date attribution and delayed-recovery rules. |
| D06 | Routine §6 Weekend Rule; MVP §§3.1, 13; current exceptional-entry UI | Exceptional learning uses a separate regular learning session; an existing review session is never expanded or silently converted. |
| D07 | Kickoff §§4, 6 | Defers the suggested dispute flag/note/UI/workflow; keeps immutable results and versions. |
| D08 | Kickoff §§9–10 | Mock-first implementation. Live provider configuration and all paid evaluation limits require separate approval. |
| D09 | MVP §4 Guardrails; kickoff §§5–7 | Confirms pending Day 0 feedback prevents full learning completion; Day +7 review completion remains AI-independent. |

The routine's draft-status banner and old reports' undeployed wording are historical; the approved MVP and owner's current baseline establish approval and deployed Slice 01/02 status. Do not rewrite that history.

## 2. Approved decisions and acceptance specifications

### D01 — Score 2: No correction needed

**Reason:** A correct target-word use should not require fabricated revision or an inaccurate inability claim.

**Behavior:** After an accepted score of 2, offer `No correction needed`. Persist `choice_kind=no_correction_needed` and the actual action timestamp before requesting or revealing Stage 2. Keep the original score/reason/hints untouched. Stage 2 still provides the educational explanation. It may return the unchanged original as its natural version; do not manufacture edits. The explanation must distinguish correct target usage from any optional unrelated grammar improvement.

**Edges:** This choice is illegal for 0/1 and before an accepted evaluation. Score 2 may have zero hints. The learner may instead submit a genuine second attempt or choose the existing explicit skip. The first persisted choice wins; retries of the identical choice return it, conflicting choices fail. A second sentence equal under the comparison normalization to the original is not a genuine second attempt; offer the approved score-2 acknowledgment instead. Do not apply Day +7 near-match thresholds as an automatic semantic rejection rule to self-correction.

**Acceptance D01:** Score 2 plus persisted acknowledgment unlocks Stage 2 without a second sentence; scores 0/1 reject the same request at the DB boundary. Reload preserves the choice. Two competing choices cannot both win. Stage 1 never contains a corrected sentence. First score remains unchanged after explanation.

### D02 — Copied Day +7 sentences

**Reason:** Independent production must measure fresh work without corrupting independently recorded recall or existing history.

**Behavior:** Before accepting a new Day +7 production, compare it with the stored Day 0 sentence and source example using §3. Block exact/normalized copies; leave the sentence editable and preserve an already-saved recall. A near-match warning permits an explicit continue after the learner reviews it. Never show the comparison sentence, meaning, or example before production is accepted; a warning can say “too similar to an earlier sentence” without leaking the answer.

For historical productions, add a versioned copy-check annotation, with actual check time. Never change the original sentence, recall, reveal, acknowledgment, completion, dates, or an accepted score. Annotation does not automatically change official metrics or eligibility. A historical pending sentence may receive its first user-requested Stage 1 assessment, with the annotation retained and no retroactive claim of verified independence.

**Edges:** Repeated blocked submissions do not generate production rows, new recalls, remedials, or provider calls. A corrected submission becomes the one official production only after acceptance. An existing accepted production always returns its original text; running a new checker never enables replacement. Extra-practice productions remain excluded from official Day +7 metrics. Historical near-match review is an integrity annotation, not the deferred score-dispute workflow.

**Acceptance D02:** Exact and normalized copies of either reference fail both initial and partial-production save paths; recall IDs/results/dates and a Forgot remedial remain unchanged. Near-match acceptance works without showing references. Historical check insertion leaves byte-for-byte baseline evidence and completion unchanged. Algorithm-version retries are idempotent.

### D03 — Day +7 AI evaluation

**Reason:** Obtain the official production score without making recall practice depend on another correction cycle.

**Behavior:** Evaluate the existing `review_productions` row through Stage 1 only. Preserve one accepted score/reason/hints and its versions. Do not create Day +7 learner-choice or correction fields. The existing recall → required independent sentence → answer reveal → acknowledgment gates determine review completion.

**Edges:** Evaluate historical pending productions only on explicit request. Determine Day +7 purpose through the existing attempt and checkpoint-7 obligation, not simply the existence of a production. A combined milestone/remedial card retains separate obligations and one original attempt. Unscored is not zero; exclude unscored from both Production Accuracy numerator and denominator, and show their count separately in later reporting.

**Acceptance D03:** Reject Day +7 Stage 2 operations. Provider outage does not prevent an otherwise valid review completing. Retrying a completed evaluation returns it. No changed recall, duplicate production, moved schedule, or backdated assessment results.

### D04 — Day 0 quick recall

**Reason:** Capture genuine immediate practice with minimal administration.

**Behavior:** Show target only; learner recalls meaning mentally, chooses Remembered/Forgot, then reveals the answer and acknowledges checking it. Persist the first choice before reveal. No typed meaning, AI grading, or remedial scheduling is required for this practice. A Forgot result can still finish once checked.

**Edges:** Store independently of `review_attempts` and `review_obligations`. One first quick-recall result per learned word; repeats cannot replace it. Reveal and acknowledgment retries are idempotent. Acknowledgment without reveal fails. Later-day continuation is labeled as §4 specifies. An optional paragraph is not a recall/completion requirement.

**Acceptance D04:** All four steps survive reload. An attempted result alone cannot complete learning. A checked Forgot can. Five scheduled milestones remain unchanged; no Day 0 result contributes to delayed retention or official Day +7 production.

### D05 — Cross-midnight sessions

**Reason:** Recovery must retain work without inventing dates, immediate practice, or active-day awards.

**Behavior:** Preserve `study_sessions.local_date`, existing `learn_date`, schedule dates, and original recall/completion evidence. New action timestamps come from the database; local action dates derive from that timestamp and a validated current browser IANA timezone. Persist the timezone used; do not reinterpret old events after a timezone change. Recovery starts paused and excludes interruption time. Detailed continuation and attribution rules are in §4.

**Edges:** A provider response after midnight is not learner activity. Finishing an old draft is not proof that its original date was a completed routine. Prior-day MVD/review qualification rules remain unchanged. Closed incomplete history is never reopened.

**Acceptance D05:** Test Cairo and Los Angeles boundaries, timezone changes, paused reload, learner action before/after midnight, delayed quick recall, and provider-only completion after midnight. All original dates remain unchanged; no action is credited to a day on which it did not happen.

### D06 — Exceptional learning on review days

**Reason:** A review session must not acquire words it cannot validly complete with its established predicate.

**Behavior:** New exceptional study starts a regular `learning` session with explicit exceptional consent. From a review draft, offer “Finish review” when eligible or “Close unfinished and keep work”; explain that a separate learning session starts afterward. Require an explicit choice before closing; do not auto-close or convert. Resume any existing draft first. Only after closure, re-check current date and require the current day's exceptional consent where applicable. Keep one active draft.

**Edges:** Due reviews left unfinished remain due and gate new learning. A concurrent start resumes the existing draft or safely creates one through the existing unique index. Existing historical review sessions containing words stay intact; do not retype/reclassify them or silently mark them complete. A legacy open review draft containing words can close unfinished, preserving evidence. First-day MVD learning remains the accepted one-word exception, not a regular-learning conversion.

**Acceptance D06:** Review-only entry rejects new words even when `exceptional_learning=true`, through direct insertion and save RPCs. Starting exceptional study while a review draft exists cannot create another draft. Finishing/closing preserves reviews, then a separately identified learning session starts. Friday/Saturday and midnight consent tests pass.

### D07 — AI score disputes

**Reason:** Preserve reviewability without adding an unneeded adjudication system.

**Behavior:** No dispute UI, submission endpoint, dispute table, adjudication, or automatic regrading in Slice 03. Keep accepted output, actual provider/model, rubric/prompt/schema versions, acceptance timestamp and call provenance. Historical copy annotations under D02 are separate integrity facts.

**Edges:** A later model/prompt change cannot replace an accepted evaluation. General logs must not contain raw learner sentences or full prompts. Sufficient evidence does not require retaining full raw provider responses.

**Acceptance D07:** Reconfiguration/retries leave accepted scores and versions unchanged. No dispute infrastructure is introduced. Stored evidence supports later authorized inspection.

### D08 — Model and API budgets

**Reason:** Establish correctness without unapproved expenditure or a false claim of model quality.

**Behavior:** Use a deterministic fake provider in local implementation/tests. Do not select a live model or call it merely because a key exists. A separate owner gate must approve model snapshot, provider configuration, per-stage retry ceiling, daily calls/spend, timeout/output-token limits, and real-eval allowance/reviewer. Default automated checks are offline and free.

**Edges:** Mark mock provenance explicitly; never present synthetic local scores as real learner assessments or include them in official live metrics. Production live mode fails closed until approved configuration is complete. Mock mode is restricted to disposable local/test environments. Disable implicit SDK billable retries unless covered by the approved retry accounting. Offline tests use finite synthetic timeout/lease/budget settings, explicitly unrelated to production settings.

**Acceptance D08:** A configured real key does not change default tests to live calls. Missing approval/configuration returns unavailable. Fake successes and failures test plumbing only. Real-model educational quality is reported “not run” until an approved run actually occurs.

### D09 — AI unavailable

**Reason:** Protect work and honest completion while respecting the different Day 0 and Day +7 obligations.

**Behavior:** Save original evidence before any AI request and save the Day 0 learner choice before Stage 2. Provider failure does not create a grade, hint, correction, or successful stage. Day +7 review may finish with unscored production. Regular learning stays draft/pending while required coach or learner steps are incomplete. Allow explicit retry, paused recovery, or closure as incomplete.

**Edges:** Expired claims can be reclaimed subject to limits; live claims cannot be stolen. A late response cannot supersede a newer claim. A provider success followed by failed DB commit is not an official assessment. Returning after sign-out reloads actual persisted status. Completed MVD/review evidence is never invalidated by a coach failure.

**Acceptance D09:** Exercise configuration missing, 429, 5xx, timeout/network, refusal, incomplete/malformed/semantically invalid output, process death, failed commit, two tabs and exhausted budget. No evidence loss or phantom completion. Explicit retry returns saved success if one already exists.

## 3. Independent-production comparison contract (proposed version 1)

Comparison keys are derived values only. Preserve every character of accepted learner text; never store a normalized replacement as the sentence. Compare against both stored reference texts on the trusted write path, including `record_review` and later `finish_review_feedback` production insertion. Application checks alone are insufficient.

### 3.1 Deterministic normalization

Apply in this exact order to candidate and each reference:

1. Unicode NFKC normalization.
2. Map curly single quotes U+2018/U+2019 to ASCII apostrophe; curly double quotes U+201C/U+201D to ASCII double quote. Map U+2010/U+2011/U+2013/U+2014 to ASCII hyphen.
3. Lowercase ASCII A–Z only, avoiding locale-dependent differences between JavaScript and PostgreSQL. Other Unicode letters remain as normalized.
4. Replace runs of the following whitespace with one ASCII space and trim: U+0009–000D, U+0020, U+0085, U+00A0, U+1680, U+2000–200A, U+2028/U+2029, U+202F, U+205F, U+3000.
5. Remove a trailing run consisting only of ASCII `.`, `!`, `?` and spaces, then trim again. Preserve internal punctuation, apostrophes, numbers, word order and all other characters.

Reject raw exact equality or nonempty normalized equality with either reference. An empty normalized candidate fails independent-production validation without discarding a saved recall. Mirror this algorithm in the authoritative DB check and pure application check with shared golden vectors. Record `comparison_version=1`; changing it requires a version bump and regression review, not retroactive evidence edits.

| Boundary | Expected behavior |
| --- | --- |
| Case, leading/trailing whitespace, repeated spaces, line breaks, nonbreaking spaces | Normalized copy is blocked. |
| Full-width Latin letters, compatibility characters, composed/decomposed equivalents | NFKC equivalents are blocked. |
| Curly versus straight quotes; mapped dash variants | Normalized equality is blocked. |
| Final period/question/exclamation variants | Equality after terminal stripping is blocked; punctuation alone is not new production. |
| Internal hyphen removal, word insertion, changed negation, numbers, tense or word order | Not normalized equality; near-check may warn. No stemming, translation or semantic equivalence rejection. |
| Non-ASCII case differences, zero-width characters, other punctuation | Retained; no claim of exhaustive copy detection. May warn; not automatically normalized away. |
| Identical short sentence | Block equality even when too short for near-match heuristics. |
| Same target word only/common short phrase | Shared vocabulary alone is not a copy; normal sentence validity still applies. |

### 3.2 Near-match warning

For a reproducible initial heuristic, tokenize the normalized strings by spaces. If both contain at least five tokens, compute token-sequence Levenshtein similarity `1 - distance / max(token_counts)`. Warn at similarity >= 0.85 and below exact equality. This is a warning heuristic, not an independence judgment or model call. Record an explicit continue timestamp when a warning is accepted. Shared phrasing may be legitimate; do not reject it automatically or expose the reference text. Threshold changes are versioned.

Historical checks are append-only records by production/comparison version. Annotate exact, normalized, near or no match and which reference matched. Do not introduce rejected-text audit storage or a dispute workflow. A no-match result means “not detected by this checker,” not proof of independence.

## 4. Calendar, recovery and completion attribution

These are proposed precise operational rules implementing D05, not edits to historical data:

1. **Identity:** A session keeps its original local date and type. A word keeps its recorded learn date. Neither is moved when feedback or recall is finished later. Milestones remain offsets from that word's learn date.
2. **Action clock:** New writes record database time plus validated browser timezone and derived action date. Browser-provided timestamps/dates never authorize backdating. Existing Slice 01/02 timestamp semantics are retained; do not reconstruct missing historical timezone information.
3. **Recovery:** Restore the current persisted stage, original IDs and saved evidence; pause the timer. A local/cloud conflict needs the existing explicit recovery choice. No repeated first test or automatic AI request on reload.
4. **Later-day regular learning:** A draft may continue to finish its saved words. New word entries use their actual learning day, retaining the session's original date; a new-day unsaved draft must require confirmation of the current learning date rather than silently reusing yesterday's default. Existing saved dates are never edited. Review-first gating checks current due work before new words, while retaining the original-date completion requirements. On Friday/Saturday, new-word acquisition additionally needs explicit current-day exceptional consent; consent from another day is not carried forward. This adds safeguards for new Slice 03 actions, not retrospective date corrections.
5. **Quick recall:** Same-local-day practice is labeled “Day 0 session-end practice,” without claiming a scientifically fixed immediate interval. A first recall performed on a later local day is recorded as `delayed_session_practice`, with actual date, while its expected learn date remains unchanged. It satisfies the procedural end-of-session recall/check step for recovery, but MUST NOT be labeled an observed Day 0 immediate result, +1/+7 milestone, or delayed-retention test. This is an explicit recovery interpretation proposed for review; no invented immediate result is inserted for the missed day. A midnight crossing between recall and answer check preserves each timestamp separately.
6. **Regular completion:** Once all required evidence is present, a later-day explicit finish may complete the original draft. Store actual completion timestamp/date/timezone separately from session date. UI: “Session started X; completed Y; delayed session practice” where applicable. No completed-routine award is backfilled to X. If the learner cannot or does not finish, preserve the draft or close incomplete.
7. **Existing practice qualification:** Keep the current MVD/review predicate: qualifying recalls and answer acknowledgments must belong to the session's local date; existing MVD learn qualification uses its stored word learn date. If that evidence was fully earned before midnight, a later finish can close it as completed with its actual close time. If qualification is missing, later-day attempts cannot substitute for same-day MVD/review evidence. Close unfinished, start today's session, and recover original partial reviews without replacing them. Do not tighten or reinterpret the deployed predicate retrospectively.
8. **Activity attribution:** Genuine new learner work is attributed to its actual action date. A provider response, retry alone, opening a page, or pressing Finish without new practice does not earn another active day. An MVD qualified entirely on X but closed on Y belongs to X's qualifying activity, not a new award on Y. A resumed learning session can contain genuine actions on both dates, but completion is recorded on its actual finish date, never used as proof that all steps occurred on the start date. Count distinct qualifying dates, not callbacks or sessions. Progress calculation/UI remains outside Slice 03.
9. **Historical follow-up:** Explicit coach follow-up may reference an old word/production and gets a new timestamp. It cannot update an old closed session, its timer, completion, word date or schedule. Do not attach follow-up actions as retroactive learning-session completion evidence.

No rule above auto-creates catch-up words, moves reviews, awards a full two-word plan for one actual word, or changes the first recall/score.

## 5. Workflow state transitions

State labels are conceptual. Prefer deriving educational stage from durable evidence and accepted-call references; do not maintain an independently editable status that can disagree with evidence. Transport status belongs to call attempts. Every mutation validates owner, source, allowed transition and idempotency.

### 5.1 Day 0 regular-learning coach

| Current state | Event and durable preconditions | Next state / visibility |
| --- | --- | --- |
| Notes draft | Due review gates satisfied; acquire notes, hide notes, author sentence | Independent-sentence draft; no AI text |
| Sentence draft | Save through owned active session with selected-word limits | `awaiting_evaluation`; exact `words.first_sentence` exists before provider |
| Awaiting evaluation | Trusted caller claims evaluation | Stage unchanged; `evaluation_running` transport status |
| Evaluation running | Valid output and current claim commit atomically | `awaiting_learner_choice`; score/reason/0–2 hints only |
| Awaiting learner choice | Persist genuine second sentence OR explicit skip OR score-2-only acknowledgment | `awaiting_correction`; choice write-once |
| Awaiting correction | Trusted caller loads stored original/evaluation/choice and claims Stage 2 | Stage unchanged; `correction_running` |
| Correction running | Valid output and current claim commit | `correction_ready`; natural version/explanation can now be fetched |
| Correction ready | Learner explicitly opens stored correction; save first reveal time | `feedback_complete`; continue to next word/batch |
| All word feedback complete | Optional paragraph saved or skipped | Quick recall available |
| Quick recall not attempted | Save Remembered/Forgot before revealing | `recall_saved` per word |
| Recall saved | Record reveal; return stored answer | `recall_revealed` |
| Recall revealed | Explicit answer-check acknowledgment | `recall_checked` |
| All required evidence complete | Explicit finish with current session version and timing | Completed original session, actual finish metadata |

The first correction reveal is a learner action, not proof of learning quality. Quick-recall acknowledgment is separate. A missing paragraph never blocks. Reducing the chosen count is explicit and cannot go below saved words; all saved words require their own evidence. First-day MVD retains its simpler accepted completion predicate and does not inherit these coach requirements.

### 5.2 Day +7: two independent axes

**Review axis:** `due` → `recall_saved` → `production_saved` → `answer_revealed` → `answer_checked/complete`. The normal UI can submit recall and candidate together. If the candidate is a copy, durably preserve a valid new recall (and Forgot remedial) but return a structured `production_rejected` outcome; do not throw an exception that rolls back that recall. Partial recovery uses the same attempt ID. No meaning/example reveal until production is accepted. Warning continuation saves its acknowledgment and production together. Every production insertion path enforces the same comparison.

**Evaluation axis:** `production_saved/awaiting_evaluation` → claimed call → `evaluated` upon the first accepted Stage 1 result. It may run before or after review completion, only after production exists and on explicit request. It never unlocks or blocks the review axis. No Stage 2, learner choice, or AI correction reveal on Day +7. Historical already-revealed/completed records keep their established review state, even if annotated as suspected copies.

### 5.3 Failures and recovery, both purposes

| Condition | Durable outcome | Recovery |
| --- | --- | --- |
| Missing configuration/live approval | No accepted result; source and learner actions remain | Show unavailable; no network call |
| Active exclusive claim | Return in-progress, no second claim/call | Read status; explicit retry after expiry if no result |
| 429/5xx/network/timeout | Classified failed call; educational stage unchanged | Explicit bounded retry; no unapproved automatic billable retries |
| Refusal/incomplete/invalid output | Specific terminal failure; no accepted output | Keep evidence, manual retry subject to cap |
| Process dies | Call remains running until lease expiry | Later claim atomically expires old attempt and reserves new one |
| Stale response after reclaim | Cannot commit result | Mark stale metadata if possible; reload current result/status |
| Provider success, DB commit fails | No official result unless transaction committed | First read DB; if absent, explicit retry may repeat external charge |
| Response lost after successful commit | Accepted result already exists | Return saved result; no new provider call |
| Budget exhausted | No new claim/network request | Show limit; later approved recovery only |
| Navigate/sign out/reload | Durable evidence unchanged | Reauthenticate, recheck ownership, restore paused stage |
| Close incomplete during call | Closed session remains immutable | Accepted follow-up may persist against source if claim valid; cannot complete/reopen session |

No DB transaction spans provider I/O. A stage claim and budget reservation are atomic. Lease tokens fence stale commits. One accepted DB outcome is guaranteed; exactly-once external charging is not promised. Provider failure status is not a successful educational transition.

## 6. Session-completion truth table

Definitions: R = required scheduled review cycles complete; A = every review attempt started in this session is fully checked under `review_attempt_is_complete`; W = 1–3 actual saved words equals explicit chosen count; C = accepted Day 0 evaluation + valid learner choice + accepted correction + correction reveal for every saved word; Q = every saved word has first quick recall + reveal + answer acknowledgment. Optional paragraph is excluded. All completion attempts require an owned draft, valid active intervals and current version; idempotent identical retry returns an existing completion.

| Session / evidence | AI condition | Completion | Attribution / unresolved work |
| --- | --- | --- | --- |
| Regular learning: R+A+W+C+Q | All required accepted | Yes | Actual finish date; planned 2 versus actual count shown |
| Regular: zero words, count mismatch, R or A false | Any | No | Keep draft or close incomplete; explicit count change permitted within bounds |
| Regular: evaluation pending/failed, including all words saved | Unavailable | No | Pending feedback; evidence retained |
| Regular: evaluated but learner gate missing, correction missing or not revealed | Any | No | Resume exact missing step |
| Regular: C complete but recall/result/reveal/check missing for any word | Any | No | Finish Q; Forgot is not failure once checked |
| Regular: no connected paragraph, all other evidence complete | Healthy | Yes | Optional item has no effect |
| Regular: resumed after midnight, R+A+W+C+Q complete | Accepted; Q may be delayed practice | Yes | Original session date retained; actual finish date; no fabricated immediate result or retroactive award |
| MVD due: stored distinct targets checked on session date; A true | Any, including unscored Day +7 | Yes | Existing target/date qualification; unattempted backlog stays due |
| MVD extra: two distinct prior words OR one word with independent sentence; checked on session date; A true | Any | Yes | Extra practice only; no milestone/production metric substitution |
| MVD learn: accepted first-day one-word evidence; A true | Any, no coach/Q requirement | Yes | Existing learn-date qualification; not full regular learning |
| Any MVD: target missing or any started answer unchecked | Any | No | A satisfied minimum never excuses another started unchecked attempt |
| Review-only: no words, genuine same-session-date checked practice, no outstanding reviews through session date; A true | Any, including pending Day +7 | Yes | Preserve existing predicate and actual closure metadata |
| Review-only: empty, outstanding required reviews, unchecked attempt, or legacy words in draft | Any | No | Finish reviews or close incomplete; no conversion to learning |
| Prior-day MVD/review: qualifying evidence already complete on original date | Any | Yes, even if explicit closure is later | No new active-day award for later Finish alone |
| Prior-day MVD/review: missing same-day evidence; work performed only later | Any | No for old session | Close incomplete; start current session; retain partial original reviews |
| Any closed incomplete historical session | Any later follow-up | Never change to completed | Follow-up evidence has its own actual timestamps |
| Any already completed session | Later outage/copy annotation/model change | Remains completed | No retroactive invalidation or evidence rewrite |

For a regular draft crossing midnight, current due review gating also applies before further new-word entry; finish checks do not silently mark newly due obligations complete. Existing MVD/review branches continue to use their established session-date eligibility. MVD date qualification is a session award rule; raw later-day practice remains factual evidence on its actual date.

## 7. Evidence ownership and architecture boundaries

| Class | Authoritative content | Authorized writer |
| --- | --- | --- |
| Learner-authored / self-reported | Existing Day 0 and Day +7 sentences; recall; second sentence/skip/no-correction acknowledgment; correction reveal; quick-recall/check; optional paragraph | Authenticated owner through checked operations; first evidence write-once |
| AI-generated | Accepted score/reason/hints/tags; correction/explanation; provider/model/version metadata | Trusted server result-commit operations only; never browser-supplied official output |
| Application-controlled | Source linkage, purpose, actual timestamps/date derivation, copy classification, stage claims/leases, budget reservation, accepted-result references, completion | Database and trusted application workflow; no LLM control |

Logical separation is mandatory even where typed column groups share a physical table. Browser reads of accepted AI results use owner RLS. The original sentences remain in `words.first_sentence` and `review_productions.first_sentence`; references are not replacement copies. Existing `review_feedback` continues to mean learner answer checking, not AI feedback.

Keep the modular monolith: UI/actions → coach service → pure workflow/checks + engine; repository owns persistence. Engine has plain linguistic inputs, no Next.js/Supabase/UI imports or database IDs. One provider seam, no queue or agent framework. Retain request-time Auth, route loading boundaries, active-interval timing and optimistic session versions. Do not cache learner output across users or log sentences/prompts.

## 8. Persistence alternatives and recommendation

### 8.1 Comparison

| Design | New coach tables | Advantages | Costs / integrity requirements |
| --- | --- | --- | --- |
| Initial Phase 1 proposal: workflows, calls, evaluations, second attempts, corrections | 5 | Separate physical responsibility; append-only result tables easy to inspect | More joins, foreign keys and coordination for one first result per stage; still needs claims, gating and atomic commits |
| Recommended: workflows + calls with immutable terminal result groups | 2 | One coordinator per existing original; one durable ledger row per call; no separate result-copy tables | Requires explicit null-to-value group guards, terminal-call immutability and atomic accepted-pointer updates; unrestricted JSON updates are unacceptable |
| Single generic JSON coach record including overwritten last error/output | 1 | Smallest table count | Reject: weak audit/retry accounting, mixed writes, easy evidence replacement and poor crash recovery |

**Recommend four new tables in total:** two coach tables, one quick-recall table, and one production-check table. This is the minimum recommended for this contract, not a claim that fewer physical tables are mathematically impossible. Combining the latter two into a generic event table would trade a smaller count for weaker typed constraints and more complex authorization. Five separate coach tables are not necessary when provider results live once in terminal call records and accepted references are write-once.

No separate table is needed for optional paragraph text: use a bounded `draft.learning.connected_paragraph` key through the existing draft/version path; it is optional, editable while draft and read-only when closed. No canonical first sentence is copied there. Workflow position in the draft is a UI hint, never completion authority.

### 8.2 Proposed Milestone 2 objects (design only; no SQL)

#### A. `coach_workflows`

- Identity: ID, owner, purpose `day0`/`day7`, exactly one source: `day0_word_id` or `day7_attempt_id`, created timestamp. Unique source per purpose. Identity immutable.
- Day 0 source references `(words.id, user_id)`. Day +7 source references `(review_productions.attempt_id, user_id)` after adding its owner-composite unique key; verify the actual attempt belongs to a checkpoint-7 obligation. Extra-practice sentences cannot masquerade as Day +7.
- Application-owned accepted-evaluation-call reference and accepted-correction-call reference. Each null → one valid committed ID only, never changed or cleared. Composite source/owner/stage checks prevent linking someone else's or another workflow's call.
- Learner-owned Day 0 choice group: kind `second_attempt`, `cant_correct`, `no_correction_needed`; optional exact second sentence, chosen timestamp/date/timezone and idempotency key. Entire group set once. Text exists iff kind is second attempt; no-correction requires accepted score 2. All choice/correction fields absent for Day +7.
- Learner correction-reveal timestamp/date/timezone, set once only after accepted correction. No second “read everything” acknowledgment required for coach completion; Q has its own answer check.
- Independent optimistic revision for coordinator writes; accepted facts determine stage. Original session is reached through the source, not copied as a new authoritative ownership relation.

#### B. `coach_calls`

- ID, workflow/owner, stage `evaluate`/`correct`, owner-scoped request idempotency key, attempt number, lease token/expiry, request/start timestamp, budget date/timezone, status and terminal timestamp.
- Status running → exactly one of accepted, failed, expired, stale. Terminal rows cannot be changed. Failure enum is finite. Failed calls contain no accepted result. Accepted results and terminal status are written atomically once, not overwritten “last feedback.”
- Typed evaluation group: 0/1/2 score, short reason, array of at most two bounded hints, controlled issues/flags. No correction fields allowed on evaluation calls. Typed correction group: natural version, concise explanation and bounded optional pattern/alternative; evaluation fields absent. Evaluation result remains the only official first score.
- Provenance: mock/live, actual provider/model, prompt/rubric/schema versions, provider request ID when available, latency and returned token usage. No general raw-response/prompt storage. Correction context references the workflow's accepted evaluation and persisted choice.
- Accepted output can only be attached by commit with a current, unexpired claim and matching workflow preconditions. Unique partial accepted outcome per workflow/stage, one active running call per workflow/stage. The commit updates accepted pointer and terminal call together. Return saved result before considering another claim.
- Claims reserve call count and worst-case spend atomically under an owner-scoped transaction advisory lock before network I/O. Count uncertain/expired calls conservatively; reconcile returned usage without exceeding reserved allowance. No fifth quota table is necessary at this scale. An unknown price/limit blocks live claims. Request metadata is append-once except the guarded running-to-terminal transition.
- Application invariants for late failures/expiry must remain safe under repeatable-read/serializable snapshots; test serialization failures and explicit retry. No transaction holds the advisory/row lock during AI I/O.

#### C. `day0_recalls`

- Owner, original word/session reference, unique word, immutable first Remembered/Forgot result, database attempt timestamp/action date/timezone, expected learning date derived from the word, timing class same-day/delayed.
- First reveal timestamp/date/timezone and first answer-check timestamp/date/timezone are separate null-to-value groups. Enforce chronological order and mandatory prior steps. First result cannot change when those later fields fill.
- Owned draft required for regular-session evidence writes; lock/write the session consistently with existing version checks. No records inserted into milestone/review tables; no remedial trigger. Closed historical follow-up must not be treated as completion evidence.

#### D. `production_checks`

- Owner, existing production attempt reference, comparison version, classification exact/normalized/near/no-match, matched reference kind(s), actual check timestamp. Append-only, unique production/version. No copied sentence text or rejected candidate archive.
- New accepted productions carry the versioned check and near-warning continuation timestamp when applicable, written together. Exact/normalized new copies never get an accepted production. A controlled historical scan may annotate existing rows, with no other writes and no automatic eligibility change.
- Authoritative insertion gate compares stored references inside the transaction; never trust client classification or bypass the check with a boolean payload. DB exact/normalized validation is mandatory. Pure near-warning calculations must be revalidated on the trusted path before acknowledgment acceptance.

### 8.3 Ownership, grants and mutation capabilities

All four tables enable RLS with owner-only read policies and no anonymous access. Expose only safe owner-scoped columns: do not grant authenticated direct SELECT on `coach_calls`, whose lease tokens and internal request fields are server-private; use a security-invoker view with column-level grants for safe fields or an explicitly owner-checked read RPC. Do not grant browser roles direct INSERT/UPDATE/DELETE on coach tables, results, checks or recall evidence. No public-executable security-definer function. Explicitly revoke default PUBLIC/anon execution on new functions; use an empty search path, schema-qualified objects and owner-composite foreign keys.

Separate capabilities:

| Operation family | Caller / checks |
| --- | --- |
| Persist learner choice, correction reveal, quick recall/reveal/check | Authenticated RPC; derive owner from `auth.uid()`, validate source and accepted state, reject result-bearing fields; version-check active session for completion evidence |
| Create workflow, claim call, fail/commit/expire, historical copy annotation | Server-exclusive RPC; no authenticated/anon execute. Verify authenticated owner in the action before each privileged call; RPC checks that explicit trusted owner matches every source/workflow/call |
| Read result/status | Owner RLS and safe projections; never return secret lease tokens or expose correction before the learner gate |
| Finish session | Existing authenticated lifecycle path, extended DB predicate; no client-supplied “all steps complete” flag |

Recommended transport is a server-only Supabase service-role adapter invoking only the reviewed RPCs. Revoke direct DML on the new tables from service_role too; grant only needed RPC execution. Security-definer routines own their scoped writes. Service role bypasses RLS, so immutable/transition triggers and constraints remain required. This is least privilege at the exposed RPC surface, not a claim that a Supabase service credential is globally least-privilege. A database administrator can still perform administrative recovery; admin threat-proof storage is not promised.

Keep the existing learner-authenticated client for ordinary writes. Never accept an owner supplied by the browser for privileged operations. An ownership check only at workflow creation is insufficient. Test authentic role/grant behavior in local Supabase as well as simulated PGlite roles; extend the test identity harness to represent server capabilities.

### 8.4 Migration impact and existing object changes

Only a new Slice 03 migration, after explicit approval. Never edit or replay the two deployed migrations.

- Add the four tables, indexes, RLS, grants, immutable-group triggers, scoped functions and safe owner views.
- Add the review-production owner-composite key. Keep `words.feedback_state` and `review_productions.evaluation_state` as legacy fixed placeholders; new projections derive actual coach state. No historical updates merely to synchronize those columns.
- Add nullable actual completion date/timezone metadata to sessions for future closes, preserving existing `closed_at` semantics. Historical values remain unknown/null; no fabricated backfill. Extend identity/closed guards so new metadata cannot be forged or rewritten, and do not enable completed-to-draft transitions.
- Extend `session_has_completion_evidence` only for regular learning; retain MVD/review branches. Keep `review_attempt_is_complete` AI-independent. Completion RPC records actual finish metadata atomically and retains idempotent response recovery.
- Extend new-word guarding/RLS and `save_session_word` to reject words in review-only sessions regardless of exceptional flag (D06), while preserving first-day MVD. Add current-date review/exceptional-consent checks for new Slice 03 acquisition (D05); retain old source/session dates and existing original-date gates.
- Extend `record_review` and partial-production insertion to enforce D02. Return a structured partial-success outcome for a saved recall plus rejected production, so callers can distinguish it from full success or complete failure. Keep the original RPC signature where feasible; a companion submission RPC is acceptable if needed to preserve legacy callers, but neither path may bypass comparison. Acknowledge this return-contract change in later application/test integration.
- Existing default word-insert scheduling and review backfill remain unchanged. No automatic coach call or word/session rewrite during migration. Historical copy checks may be a separately invoked local-tested, idempotent scan; they are not billable and do not regrade.

New table guards must prevent updates/deletes by application roles while permitting administrative disposable-user cleanup consistent with existing Auth cascades. Define the cascade graph explicitly to avoid FK deletion cycles between workflows and accepted calls; deferred accepted-call foreign keys or trigger-checked references must be reviewed and tested, not left to implicit delete order.

## 9. Milestone 2 scope and acceptance checkpoints

Milestone 2 starts only after the owner approves this design and explicitly authorizes migration work. Scope is additive database persistence and database tests; no live provider or hosted deployment. Tests may use synthetic accepted outputs solely through the trusted local-test capability.

| Checkpoint | Required evidence |
| --- | --- |
| M2.1 Upgrade preservation | Apply Slice 03 to fixtures containing Slice 01/02 words, completed/closed/draft sessions, review/remedial/extra evidence and pending Day +7. Compare original columns/digests; exactly five milestones per word; no fabricated AI/recall/completion rows. Test the protected word shape using synthetic text, not committed private learner sentences. |
| M2.2 Authorization | Anon/cross-owner reads and every mutation blocked; browser cannot forge grades/corrections/check classification/claim state. Privileged caller cannot attach another owner's source/call; direct protected-field writes fail. Check actual local Supabase grants/default privileges. |
| M2.3 Day 0 stages | Score 0/1/2, at most two hints, no early correction, valid second/skip/score-2 acknowledgment, write-once choice/reveal and accepted results; identical retry versus conflicting payload. |
| M2.4 Claims and recovery | Two connections race claim, evaluation commit, learner choices and correction; expire/reclaim then late response; failed commit rollback; accepted response lost; bounded call/spend reservations. Exactly one accepted result. |
| M2.5 Day +7 integrity | Both production-write paths enforce normalization; invalid sentence leaves independent recall/remedial intact; near warning continuation accepted; historical annotations preserve all old evidence. Day +7 correction operations rejected. |
| M2.6 Recall and completion | Independent quick-recall order, Forgot acknowledgment, no milestone pollution; every truth-table row verified at DB boundary, including count 1/2/3, optional paragraph, all MVD paths and partially checked multi-word reviews. |
| M2.7 Calendar and lifecycle | Server timestamps, valid timezones, cross-midnight delayed practice, actual finish attribution, same-day MVD/review constraints, review-draft exceptional learning rejection, closed history immutable; timer/session write races regress. |
| M2.8 Local regression/report | New upgrade and role tests plus existing PGlite/native race tests; local Supabase migration/lint only against disposable state after authorization. Record pass/fail/skip accurately. Do not claim browser integration or educational AI quality before those later milestones run. |

Later milestones add the mock engine/service, UI, full local authenticated regression and the separately approved live quality evaluation. Required quality work remains a human-reviewed 30–50-case starting set with versioned rubric and adversarial cases; mock tests cannot satisfy linguistic-quality release gates.

## 10. Remaining gates and document validation

D01–D09 are closed decisions. No secret, live model, or reviewer is required to start approved mock/database development.

Remaining gates:

1. Owner review of this proposed Milestone 2 design and operational details, especially the explicit later-day procedural-recall interpretation in §4.5, before writing the migration. This reviews an implementation detail of D05; it does not reopen the approved no-backdating rule.
2. Live provider/model/budgets/runtime limits/evaluation reviewer approval under D08 before any paid call. Hosting request limits must be known then; no guessed model/pricing/lease values are approved here.
3. Separate hosted deployment and Git authorization at their later release boundaries.

No application code, migration SQL or dependencies are part of Milestone 1. Historical routine/MVP and deployed migrations remain unchanged. The only kickoff changes are an amendment cross-reference and trailing-whitespace removal; its historical requirements are not silently rewritten.

Validation performed for Milestone 1: document/source consistency review, changed-file inspection and `git diff --check` (actual result recorded in the delivery message). Application tests, database commands and real-model evaluations are not run for this documentation-only milestone. No new verified Next.js framework feedback candidate arose.
