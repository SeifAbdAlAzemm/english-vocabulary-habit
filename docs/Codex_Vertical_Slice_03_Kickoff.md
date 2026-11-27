# Codex Implementation Kickoff — Vertical Slice 03

**Slice 03 amendments (20 November 2026):** The product owner's approved D01–D09 decisions are recorded in [Product and Architecture Decisions](Vertical_Slice_03_Product_Architecture_Decisions.md). They supersede conflicting earlier wording below on score-2 acknowledgment, copied production, Day +7 Stage 1 scope, quick recall, dates, exceptional sessions, disputes, provider approval, and AI outages. The document's detailed Milestone 2 design remains proposed for review; no migration or application implementation is authorized by Milestone 1.

**Project:** English Vocabulary Habit
**Slice:** 03 — AI Feedback Coach + Complete Regular Learning Wizard
**Architecture contract:** AI Coach v1.1 — modular monolith, deterministic application workflow, focused two-stage LLM integration
**Status:** Implementation handoff; **NOT** permission for hosted deployment or Git commit
**Baseline:** Vertical Slices 01 and 02 were accepted, deployed to Hosted Supabase, and committed. Slice 02's MVD completion persisted after refresh, sign-out, and sign-in on 2026-11-15.
**Design inputs:** Approved routine/MVP, independent Claude architecture review, and the owner's AI Agentic Development course notes. These are review inputs, **not replacements for approved product requirements**.

## 1. Source of truth, precedence, and reconnaissance

Read **in this order** from the existing repository:

1. `docs/English_Vocabulary_Habit_Routine_v1.1_EN.md` — approved learning routine.
2. `docs/English_Vocabulary_Habit_App_MVP_Approved_v1.0.md` — approved product/technical requirements.
3. `docs/Vertical_Slice_02_Implementation_Report.md` — current implementation and integrity rules.
4. `docs/Vertical_Slice_02_Acceptance.md` — accepted behavior.
5. Existing code, Supabase schema, migration history, RLS policies, SQL functions, test harness, and Session/Review UI. **Inspect actual code before choosing tables or paths.**

**Priority:** Approved routine/MVP > previously accepted Slice 01/02 invariants > this kickoff's implementation suggestions. If there is a conflict, **identify it explicitly**; do not silently change the routine, scoring, session-completion semantics, or existing schema. Implement the established behavior where unambiguous and report unresolved product decisions before changing them.

Preflight inspection must establish: where the immutable Day 0 first sentence actually lives; where Day +7 independent production is stored; the existing draft/session completion predicates; SQL write permissions; review timing; selected-word and AWL-order behavior; and which test scripts exist. Do not rebuild existing modules merely to match names in this document.

**Protected existing example:** `analysis`, learned `2026-11-14`, with the exact original first sentence `I do an analysis for studying English words effectively.` Preserve its completed +1 review, extra practice, original schedule, and all learning/MVD session history.

## 2. Goal and end-to-end learner journey

Enable a **regular daily learning session**: due/overdue reviews → 1–3 new AWL words (default 2; planned target remains 2) → independently authored first sentences → AI assessment and up to two hints → explicit self-correction/skip → correction and explanation → optional connected paragraph → Day 0 quick recall → truthful session completion and persisted history.

**Healthy-provider acceptance journey:** Sign in → Start Your Routine Today → complete the existing recall/reveal/acknowledgment gates for due reviews → learn each selected word with meaning/example hidden while composing the original sentence → save first attempt **before** requesting AI → receive official first assessment → independently try a second sentence or explicitly select `I can't correct it` → only then see correction → finish Day 0 quick recall → finish the session → reload/sign out/in → verify first/second/corrected evidence, initial score, timing, and accurate status in My Words / Session History.

AI outage and recovery must have an honest, separately tested path; see §§5–6. Do not pretend the healthy-provider acceptance path has been met when its required feedback is missing.

## 3. Architecture v1.1 — boundaries and responsibilities

**Style:** A **modular monolith**. Run inside the existing Next.js server process. Do **not** add a Python/FastAPI service, agent framework, workflow runtime, Redis, queue, worker pool, autonomous agent, vector database, or new workspace package just for this slice.

Use an appropriately located internal feature module (suggested layout **only if consistent with the current repo**):

```text
src/features/coach/
  actions.ts         # Next.js entrypoints: auth, ownership, request validation
  service.ts         # DB persistence -> AI call -> atomic result commit
  repository.ts      # Supabase read/write operations or scoped RPCs
  workflow.ts        # Pure allowed transitions; no network or database I/O
  checks.ts          # Deterministic input checks / independent-sentence comparison
  engine/
    index.ts         # evaluate() and correct() focused operations
    contracts.ts     # Schemas, typed results, error classes
    validate.ts      # Semantic/output checks beyond JSON schema
    llm.ts           # SINGLE provider-specific SDK boundary
    config.ts        # Model snapshots, request budgets, version metadata
    prompts/
      rubric.v1.ts
      evaluate.v1.ts
      correct.v1.ts
evals/
  dataset/            # Human-reviewed examples and adversarial cases
  GRADING_GUIDE.md
  run.ts
  reports/
supabase/migrations/  # NEW Slice 03 migration(s); immutable old files
```

**Enforce import direction:** UI/Server Actions → Coach Service → pure workflow and Coach Engine. Service/Repository owns persistence. Engine accepts **plain input data**, returns validated structured results, and must not import `next/*`, Supabase clients, UI components, or application-specific DB IDs. Enforce this through a narrowly scoped lint boundary or comparable automated test. Avoid premature DI containers, abstract base classes, separate package publishing, and multi-provider interfaces. A single `callStructured` function is enough as the replaceable LLM seam today.

| Component | Responsible for | Explicitly NOT responsible for |
| --- | --- | --- |
| Next.js UI | Learner interaction, visibility, progress/pending messages | Secret keys; deciding authoritative scores or completion |
| Server Actions / endpoints | Authenticated identity, input validation, ownership check, call service | Prompts or arbitrary client-submitted feedback |
| Coach Service | Persist → claim → call → commit; error mapping; read stored context; safe retries | Independent linguistic judgment |
| Workflow module | Deterministic allowed transitions / stage gating | Database or LLM I/O |
| Coach Engine | Scoring rubric, versioned prompts, structured generation, semantic validation | Auth, learner/session IDs, review scheduling, Supabase writes |
| PostgreSQL | Ownership, write permissions, immutable evidence, state transitions, uniqueness/concurrency, completion authority | Assessing semantic quality of English |
| Evals harness | Benchmark quality, regressions, prompt/model comparison | Production session state |

The **model is not the system**. The LLM handles variable linguistic judgment; deterministic rules (permissions, deadlines, schedule, score range, state transitions, limits, duplicate detection, persistence) belong in code/DB. This is **Product AI Engineering**, not autonomous agent execution. A TypeScript module alone is **not reusable inside .NET**: portable artifacts are contracts, rubric, prompts and tests; cross-runtime reuse later requires a service/API or a port.

## 4. AI Coach contract and educational rules

Provide two operations through the engine boundary (exact type names may vary):

```ts
interface CoachEngine {
  evaluate(input: EvaluationInput): Promise<CoachResult<Evaluation>>;
  correct(input: CorrectionInput): Promise<CoachResult<Correction>>;
}

type CoachResult<T> =
  | { ok: true; data: T; meta: CallMetadata }
  | { ok: false; error: CoachError; meta?: Partial<CallMetadata> };
```

- **Evaluate input:** target word, stored immutable first sentence, and only relevant meaning/part-of-speech/source context. A learner-written meaning note is **context, not unquestionable truth**. Never transmit user IDs, email, unrelated history, or full session records to the model.
- **Evaluate output:** `score: 0|1|2`, short `reason`, `hints` with **0–2 items**, and minimal controlled `issues[]`/ambiguity flags where useful. Controlled issue tags are a cheap future SQL-personalization hook, **not a requirement to build memory/RAG now**.
- **Correct input:** the original sentence, **the stored accepted first evaluation**, and the stored second attempt or explicit skip, loaded **by the server**, not trusted from the browser. Optionally pass the earlier hints.
- **Correct output:** minimal natural `corrected_version`, concise `explanation`, optional short transferable `pattern_to_remember`, optional alternative only if useful, and optional second-attempt outcome. This **never** replaces the official first score.
- Return typed, finite failure results such as `timeout`, `rate_limited`, `provider_unavailable`, `refusal`, `incomplete`, `invalid_output`, `configuration_missing`; do not swallow exceptions into a fake grade.

**Approved Production rubric — score the target-word usage, not general writing quality:**

- `0`: Target word missing or its meaning/usage is inappropriate.
- `1`: Intended target-word usage is understandable but needs a meaningful usage/collocation correction.
- `2`: Target word used with appropriate meaning and natural structure; no reward for unnecessary sophistication.

Unrelated grammar errors may deserve a **hint** but must not silently downgrade a correct target-word usage score. Accept legitimate alternative uses; avoid unnecessary rewrites and overconfident grading. Ambiguity can be flagged for later review/dispute, not secretly resolved by modifying learner evidence.

**Two-stage, learner-controlled reveal:**

1. **First attempt is saved immutably before the LLM call.** Never let AI generate or rewrite that attempt.
2. **Stage 1 (`evaluate`)** saves only score/reason/hints/issue tags. It **must not generate, store, return, or expose** a full corrected sentence. Hints must not reveal the exact replacement as a disguised answer.
3. **Stage 2 precondition:** user submits a genuine independent second attempt or explicitly records `I can't correct it`; persist that choice before calling the LLM. `correct()` can only run after a successfully persisted evaluation and this gate.
4. **Stage 2 (`correct`)** produces the corrected version and explanation **in light of the second attempt**; feedback should acknowledge what the learner fixed or missed. Never overwrite original or initial grade.
5. **Official first evaluation:** first successfully committed result is immutable and authoritative. Retrying a completed step returns the saved result; changing model/prompt never silently regrades history.

**Potential product gap — Score 2:** Claude suggested a `No correction needed` option. That is a reasonable UX idea, **but not automatically approved**: the existing handoff requires a second attempt or explicit `I can't correct it`. Inspect the approved routine, report whether it allows a distinct explicit `No revision needed` acknowledgment, and **do not bypass the second-step gate without an authorized product decision**. Zero hints for Score 2 is permitted.

**Day +7 independent production:** Detect exact/normalized reuse of the Day 0 personal sentence or stored source example **before counting it as independent**. For near-matches, flag for learner review rather than inventing an unapproved semantic rejection rule. Never use the Day +7 production check to alter the first recall result.

## 5. Workflow, persistence, failure, and concurrency contract

Implement a small **deterministic state machine**, not a separate Workflow Engine. Name states to fit the existing schema; conceptually:

```text
first attempt persisted
  -> awaiting_evaluation
  -> awaiting_second_attempt [after official evaluate succeeds]
  -> awaiting_correction     [after second/skip is durably saved]
  -> feedback_complete       [after correct succeeds]
```

**Failure is separately recorded state/metadata, not an invented successful transition.** The learner's work always survives provider outages and page reloads.

### Persist → claim → call → commit (no open DB transaction over network)

1. **Persist learner evidence:** Authenticate user; validate word ownership, session and selected-word rules, text bounds, and first-attempt status. Commit original text *before any AI call*. Use an idempotency key (scoped to the user/operation) so repeats do not create duplicate official evidence.
2. **Claim stage:** In a short atomic DB operation, either return the accepted result, report an already-running claim, or create an exclusive pending attempt with an expiry/lease if needed. Do not hold a DB transaction while waiting for OpenAI.
3. **Call engine:** Bound request time, attempt count, and per-user/day usage; pass stored context and only the required learner text. Validate JSON schema **and** semantic constraints (hint count/content limits/no leaked correction, allowed score, appropriate string caps).
4. **Commit result atomically:** Compare-and-set/conditional write only if the claimed request and expected state are still current. Commit official result and legal state transition together. Another tab/process cannot accept a second official score.
5. **Failure/recovery:** Save a classified retryable failure or pending status without altering learner evidence. Once the claim expires, a later user-initiated retry can reclaim safely, subject to caps. Do not start uncontrolled loops or silently invoke billable retries.

**Required failure matrix:**

| Condition | Expected observable behavior |
| --- | --- |
| Missing API key/configuration | Existing work remains; clear pending/unavailable UI; no score invented |
| 429 / 5xx / timeout / network | Bounded retry within time/cost budget; then recoverable failure; do not duplicate accepted result |
| Malformed JSON / semantic invalidity / model refusal | Record specific failure; no grading or correction revealed; bounded manual recovery |
| Browser double-click / two tabs | Only one official first assessment; other caller sees saved or in-progress state |
| Process killed mid-call | Claim expires; saved first attempt survives; retry does not overwrite a success |
| Provider success but DB commit fails | No official result exists until committed; retry may incur another API call but cannot corrupt history |
| User navigates away or signs out | Evidence persists; on return show actual pending/complete status; no phantom completion |
| Exhausted attempts/cost budget | Stop requesting provider; explain the limit and allow later authorized recovery |

Choose claim/lease strategy **proportionate to current runtime and existing DB** (do not add a queue just to implement these guarantees); document actual limits instead of assuming 45-second leases or a hosting timeout. Distinguish external duplicate charges (which may happen after an uncertain network failure) from **guaranteed single accepted database outcome**. Record actual request status and controlled retry count. Test all concurrent write paths, not only front-end disabled buttons.

### Completion rules — preserve approved product semantics

- **Day +7 milestone review:** Completion is determined by learner recall/reveal/answer-check (and required independent sentence) evidence already accepted in Slice 02. **Never block it on LLM availability**. Production evaluation can remain `pending`/`unscored`, with original review dates untouched. A missing AI score is **not** score 0.
- **Regular Day 0 learning session:** The existing approved flow requires feedback/self-correction/reveal and Day 0 quick recall for a full `completed` status. **Do not silently relax this to full completion on AI outage.** Preserve saved words and independently finished learner actions; show `pending feedback` and allow retry/continuation later. If the approved routine actually defines AI-independent learning completion, surface this as an explicit requirement discrepancy for owner decision rather than imposing a new rule from the architecture review.
- **MVD/review-only session:** Keep all Slice 02 completion semantics unchanged; absence of AI feedback must not retroactively invalidate a completed MVD or review.
- **Reporting:** Production Accuracy uses accepted **Day +7** original-sentence scores only. Unscored are excluded from both numerator and denominator and counted separately; actual reporting UI is Slice 04.

## 6. Day +7 production integration

Slice 02 already saves an immutable **new independent Day +7 sentence** with `pending_evaluation`. Use existing records. Do not create a second review attempt, rewrite the sentence, shift schedules, alter self-marked Remembered/Forgot, or backdate evaluations.

- Associate Stage 1 evaluation with **the actual existing Day +7 production row**. First successful committed score is the official production result for that sentence.
- Support safe, idempotent, user-initiated evaluation of **historical pending** Day +7 sentences, and newly saved ones.
- If supporting Stage 2 hints/correction on Day +7, enforce the identical explicit learner gate and separate evidence. Do **not** couple Day +7 review completion to Stage 2 or provider success.
- Keep Day 0 scores separate from Day +7 pilot Production Accuracy. Display no fabricated metrics or backdated activity.
- If a learner disputes an AI score, preserve the original score and annotate the dispute (minimal flag and optional note **only if it fits existing privacy/product rules**); do not automatically update official measures or silently regrade.

## 7. Complete the regular learning wizard

Extend the existing Session UI **rather than replacing it**. Retain recoverable draft, pause/resume and real active time, user-local study date, optimistic concurrency, user ownership, and selected-word limits.

1. **Review first:** Existing due/overdue recall → reveal → acknowledge gates remain mandatory; preserve Review-only and all MVD paths.
2. **Plan vs. actual:** Sunday–Thursday default **two** new words; Friday/Saturday review-only by default, with explicit exceptional learning. Allow actual **1–3** words without changing the plan or falsely claiming two words were learned.
3. **Word acquisition:** Manual AWL reference/link/source, meaning, POS, listen/speak prompt, source example, optional useful family/synonym. Hide meaning/example while user writes their **independent original sentence**. Do not claim automatic AWL-order validation without legitimate data.
4. **Coach:** For each stored original sentence, first assessment/hints → explicit second attempt or `I can't correct it` → correction/explanation, respecting actual provider availability and the authoritative DB state.
5. **Connected paragraph:** Optional after batch; not a completion condition and not counted in Production Accuracy.
6. **Day 0 quick recall:** Hide meanings, record immediate meaning recall for each newly learned word, preserve first immediate response and answer check. **Day 0 is practice**, not +1/+7 retention, and must not duplicate scheduled milestones.
7. **Truthful finish:** DB-authoritative completion based on actual required reviews, word/feedback and quick-recall evidence. Show planned versus actual count, checked reviews, active time excluding pauses, unresolved/pending feedback, and upcoming scheduled reviews.

Never change a `closed_incomplete` historical session to `completed`. Existing `analysis` may receive **explicit user-initiated follow-up** feedback if supported safely, but no historical session/date/first sentence can be modified.

## 8. Supabase data integrity, security, and migrations

**Migrations already hosted — immutable:**

- `20261114000100_vertical_slice_01.sql`
- `20261114000200_vertical_slice_02.sql`

Create only **new Slice 03 version-controlled migration(s)**, after inspecting actual prior schema. **Do not blindly create `sentence_attempts` or `ai_feedback` if compatible first-attempt/Day +7 tables already exist.** Prefer an additive, non-destructive design: separate learner-authored evidence from append-only provider results, linked to existing IDs; avoid shadow copies of official records.

Enforce at the **database boundary**, not merely React buttons:

- First learner-authored text, creation timestamp, official recall, review and milestone dates, and **first accepted assessment** are immutable where applicable.
- Second attempt (or explicit skipped state) is **write-once**, mutually exclusive, and must precede any accepted Stage 2 correction.
- One official successful `evaluate` per original attempt; one official successful `correct` per gated second attempt. Retries/audits may have separate rows but cannot replace accepted evidence.
- Idempotency uniqueness, owner-scoped operations, defensive state checks, and concurrency-safe transitions. Reject out-of-order Stage 2 writes.
- DB constraints/triggers/restricted grants or reviewed narrowly scoped RPCs protect official columns, **including against server write paths that bypass RLS**. RLS alone does not enforce write-once columns.
- Anonymous and cross-user read/write blocked. Browser cannot invent provider scores or submit accepted corrections; **browser reads only** for server-owned feedback fields. Do not grant broad client UPDATE privileges on protected records.
- If using a Supabase service-role key in trusted server code, isolate it with `server-only` and **explicitly verify authenticated user + ownership before every privileged operation**, because service role bypasses RLS. Prefer a scoped least-privilege path where existing architecture permits.
- Never hold a DB transaction open across LLM calls. Test rollback and race behavior.

Security: server-only API key, no secrets in `NEXT_PUBLIC_*`, logs, fixtures or Git; treat learner sentences as untrusted instructions **not** system commands; validate inbound text lengths, output schemas and semantics; render model text as plain text (not unsafe HTML); minimize personal data transmitted; don't log learner sentences. Use provider storage/privacy controls supported by the chosen SDK (e.g. `store: false` if applicable); verify the actual provider retention terms rather than promising zero retention. Apply modest per-user/per-stage call limits, hard maximum retries, and a spend budget suitable for one learner. Avoid unbounded telemetry retention.

**Never** deploy to Hosted Supabase, reset a remote database, edit hosted project settings, commit/push Git changes, or execute billable live-provider tests automatically. Test with local Docker Supabase and mocks; hosted migration is a separate user-approved, user-executed gate.

## 9. Provider contract and observability

**Initial direction:** Official OpenAI SDK + Responses API + strict structured output for the two focused operations, **subject to Codex verifying currently supported API/model/schema behavior during implementation**. Do not guess model IDs, current pricing, request options, or exact SDK helpers. A single `llm.ts` boundary allows the provider to change later without contaminating UI/DB logic. No LangChain, LangGraph, n8n, Hermes, or multi-provider framework required.

- Configure an explicitly chosen **model snapshot/version** for the pilot when available, plus `prompt_version`, `rubric_version` and `schema_version`; store actual model and versions with accepted feedback. Freeze grading behavior across the pilot; changes require version bump and new eval report, not retroactive regrading.
- Structured output schema is required, but **valid JSON is not proof of educational correctness**. Runtime-validate shape, score enum, hint count, length caps, no correction leakage, and permissible correction output. Handle refusals/incomplete responses defensively.
- Bounded provider timeout and carefully limited retries must fit the actual hosting environment. Document any limitation if deployment target or function time limit is not yet known. Do not block a DB transaction for network latency.
- Keep logs/metadata minimal: request/attempt ID, stage, status, model/prompt/rubric/schema versions, latency, token usage **when returned**, retry count and error class. No learner sentences, provider key, or full raw prompt in general logs. Give actual cost estimates only after model prices/usage are verified.
- A controlled SQL view or test report is adequate for simple p50/p95 latency, failure and invalid-output tracking. Do not add LangSmith/Langfuse solely for this single-learner slice.
- Keep mock AI calls deterministic and free in routine tests. Real provider smoke tests/evals are **opt-in only**, record actual billable usage, and must not be a prerequisite for offline CI success.

## 10. AI quality evaluation plan — separate from software tests

Create a **human-reviewed golden dataset before final UI sign-off**. Start pragmatically with **30–50 well-labeled examples** (not an invented claim of statistically reliable model accuracy) and leave room to expand toward ~80+ as pilot evidence grows. Favor quality and edge-case coverage over quantity. Include: target-word absent, incorrect meaning, wrong POS/collocation, valid but simple sentences, legitimate alternative usage, correct word usage with unrelated grammar error, 1-vs-2 borderline cases, ambiguous context, exact reused example, mixed language, and prompt-injection attempts.

Add `GRADING_GUIDE.md` with rubric anchors and a human adjudication method. Where practical, ask a second competent English reviewer to adjudicate ambiguous/borderline examples. Label LLM-generated synthetic examples as synthetic. Do not use the real learner's private sentences in a committed test fixture without explicit approval and review.

**Evaluate two kinds of correctness independently:**

1. **Deterministic software contract:** correct state transitions, permissions, immutable records, 0–2 enum, ≤2 hints, output caps, no early full correction, idempotency, retry/timeout bounds, and no invented score. Target **100%** on these binary safety/contract checks.
2. **Educational AI quality:** grade agreement against human rubric, severe `0↔2` reversals, score inflation, relevant but non-leaking hints, minimal natural correction, second-attempt responsiveness, and correct handling of ambiguity. Proposed initial targets (to calibrate with real labels, not universal statistical guarantees): roughly ≥80% exact score agreement, **zero** severe `0↔2` cases in the reviewed critical set, **zero** complete-sentence leaks in Stage 1, and human-reviewed meaning preservation for correction.

A mock provider validates plumbing **only**. It does not validate linguistic quality. Do **not** report educational quality as passed unless a controlled real-model eval actually ran. Version dataset, model, prompts, rubric and report together. If credentials or reviewers are unavailable, deliver the runnable harness plus accurate **unverified/pending quality gate**; do not silently claim release-ready AI quality or use invented scores to pass tests. Keep model/usage/budget under explicit user control.

## 11. Implementation order and open decision gates

1. **Inspect first:** document existing Schema/Session/Review/Day +7 invariants, then show a short impact map (existing vs new) before making schema changes.
2. **Check product gaps:** confirm score-2 self-correction path, Day 0 AI-outage completion policy, disputed-score handling, target-only rubric interpretation, independent Day +7 duplication policy, and official-first-score rule against the approved routine. **Do not silently resolve disagreements by changing product behavior.** If a decision is not already approved, preserve existing requirement and flag the alternative as a recommendation.
3. **Secure persistence:** additive SQL migration, owner-scoped writes, immutable evidence, idempotent claim/commit and database tests.
4. **Engine and tests:** schemas, prompts, rubric, single provider seam, semantic validators, fake provider, golden data and eval runner.
5. **Service/UI integration:** reliable two-stage flow, retry/pending recovery, Day +7 integration and regular learning wizard.
6. **Full local regression:** migrations and strict lint, unit/integration/concurrency/local authenticated browser tests, no production connection or paid calls.
7. **Deliver implementation report + unresolved decisions + manual acceptance steps.** Stop for explicit user authorization before remote migration and before Git commit.

**Deferred improvements (not this slice):** SQL personalized error summaries; semantic RAG/embeddings; fine-tuning; adaptive tutoring/agentic decisions; additional providers/models; dedicated service for other runtimes; job workers/queues for real scale; full Progress dashboard/metrics; automated score disputes/adjudication; a new monitoring platform.

## 12. Tests and acceptance criteria

Add unit tests, DB integrity/RLS/concurrency tests, and real authenticated **local** browser tests where possible. At a minimum, prove:

1. **Rubric / feedback:** 0/1/2 target-word scoring contract; ≤2 hints; no full correction or equivalent replacement leaked before valid second/skip; proper correction context after gate.
2. **Persistence:** original first sentence and first accepted grade unchanged across reload, retry, second attempt, new model configuration, and extra practice; two clients cannot accept two official grades.
3. **Failure matrix:** missing key, 429/5xx/timeout, malformed output, refusal, killed call, failed commit, multiple clicks/tabs, exhausted budget → truthful pending/retryable status without invented grade, lost sentence, or bypassed gates.
4. **Day +7:** existing and newly saved pending records can be evaluated idempotently; review remains completed and original recall/date/evidence untouched even if AI unavailable; no new official attempt created.
5. **Regular learning:** due reviews cannot be bypassed; full session completion follows approved evidence gates, including Day 0 quick recall and feedback under the established rule; no phantom completion on provider error.
6. **Word count:** 1, 2, or 3 actual words while plan remains 2; optional paragraph absent still allows healthy-path completion.
7. **Day 0:** independent immediate recall and answer check stored separately; not mistaken for +1/+7 retention; official review schedule unchanged.
8. **Session history:** one active draft, historical `closed_incomplete` immutable; active stopwatch excludes paused/recovery time; refresh/sign-out/sign-in restores evidence.
9. **Security:** anon/cross-user read/write blocked; fake provider responses or malicious client payload cannot bypass server/database ordering; privileged server path checks ownership.
10. **Regression:** `analysis` exact original evidence, +1 completed review, remedial reviews, due/overdue, all three MVD pathways, review-only completion, midnight/timezone boundary, local Auth runtime.
11. **Quality-eval reports:** deterministic/mock tests pass without keys; real-model evaluation results are clearly reported as passed/failed/not run, never fabricated.

Run these **where scripts exist**; report every pass, failure, skip, or missing script honestly:

```powershell
npx --no-install supabase db reset --no-seed
npx --no-install supabase db lint --schema public --fail-on warning
npm test
npm run test:concurrency
npm run test:runtime
npm run lint
npm run typecheck
npm run build
git diff --check
```

Add a local AI eval runner command if appropriate, but **do not execute billable real-model tests without separate approval and configured limits**. All default tests must use a deterministic fake `callStructured`/mock provider. Include SQL-backed adversarial and concurrent writes, not just happy-path UI screenshots.

## 13. Out of scope

- My Progress charts/metrics UI, streaks, 14-day evaluation/plan advancement, PDF/Excel export, Parking Lot and broad search/polish beyond required feedback usability (later slices).
- Autonomous agents, LangChain/LangGraph/n8n/Hermes, Python/FastAPI service, multi-agent orchestration, RAG/vector DB, fine-tuning, adaptive review scheduling, OCR, voice pronunciation scoring, AWL scraping or corpus ingestion.
- Changes to +1/+3/+7/+14/+30 milestones, the official two-per-day plan, older closed sessions, historical dates, and learner-authored first attempts.
- Provider-agnostic framework, separate npm workspace package, Redis queue, worker orchestration, and unrelated infrastructure redesign.

## 14. Deliverables and release boundaries

Return:

1. Short architecture-impact report: actual existing data model, chosen module boundaries, changes versus the approved baseline, and any unresolved decisions.
2. Implemented UI/learning workflow with requirements mapped to tests, and actual files/migration(s) added or modified.
3. AI contracts, chosen provider SDK/model **only if actually configured**, **environment variable names only**, state/timeout/retry/usage behavior. **Never reveal secrets**.
4. Database integrity and proof: immutable evidence, DB privileges/RLS, stage transitions, concurrency, Day +7 separation, and session completion rules.
5. Actual test counts and command outputs, the golden-set dataset/runner and **real-model eval status explicitly marked** (run / not run / blocked), known reliability and teaching-quality limits.
6. Local manual acceptance checklist: normal two-word healthy-provider session; score-2 UX; AI outage/retry; previously saved `analysis`; already-pending Day +7; two-tab/reload; full sign-out/sign-in persistence.
7. Safe hosted release procedure only, **not execution**: `migration list --remote` → read-only pre-deployment evidence snapshot → `db push --remote --dry-run --skip-vault` → **user-executed** `db push --remote --skip-vault` → post-deploy read-only checks. Verification queries must work as a read-only role and must not require invoking privileged app-only SQL functions.
8. Explicit confirmation that **no hosted deployment, remote configuration mutation, paid real-model call, Git commit or push** occurred.

**Start work inside the existing repository only after reading source-of-truth documents and inspecting the current implementation. Implement the approved Slice 03 scope; do not substitute architecture review suggestions for product approval.**
