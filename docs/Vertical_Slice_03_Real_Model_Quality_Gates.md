# Slice 03 — Real-model quality evaluation and approval gates

Status: preparation only, 21 November 2026 (Africa/Cairo). **No live provider is selected, installed, configured, approved or executed.** D08 remains controlling. This checklist authorizes no expense or deployment.

## Gate Q0 — Written configuration approval: BLOCKED

Before implementation or any billable request, the owner must approve a recorded configuration containing:

| Required decision | Current state |
| --- | --- |
| Provider, exact dated/model snapshot ID, availability and fallback behavior | Unselected. No floating alias or silent fallback. If snapshots are unavailable, document the limitation and obtain approval. |
| Official SDK package/version and selected endpoint | Uninstalled/unverified. Inspect the provider's then-current official documentation and installed SDK before choosing syntax. |
| Exact prompt/rubric/schema/engine and dataset versions | Existing baseline: `coach.evaluate.v1`, `coach.correct.v1`, `production.rubric.v1`, `coach.schema.v1`, `coach.engine.v1`; later changes need version review. |
| Per-stage network attempts, retryable classes, timeout and output-token ceiling | Unapproved. Specify evaluate/correct separately; no numeric live limits inferred from mock fixtures. |
| Per-request input/output bounds; daily per-user and aggregate call/spend caps | Unapproved. Include UTC budget rollover, uncertain calls and emergency disablement. |
| Lease duration and hosting request/process limits | Unknown. Lease must safely exceed the entire approved provider deadline/attempt envelope while preserving stale-token fencing. |
| Real evaluation request/cost allowance, operator and reviewer | Unappointed/unapproved; no request can start merely because a key exists. |
| Provider storage, retention, residency, training/data-use and telemetry settings | Unverified; approve supported controls and actual account terms, without promising zero retention. |

Keep API credentials server-only in the deployment's secret manager; no `NEXT_PUBLIC_*` provider secret, environment-file commit, browser payload or general log. Review rotation, access, revocation and recovery. Send only the saved linguistic input; meaning notes are fallible context. Do not send learner/account IDs, unrelated history or private work details. Obtain appropriate owner consent before using private learner work in an evaluation dataset.

## Gate Q1 — Adapter and strict-output compatibility: NOT RUN

After explicit implementation approval, prove both operations through the existing single `callStructured` seam. Do not add another provider framework.

The current provenance runtime schema permits mock mode only, and the application service/repository intentionally reject live configuration. A real adapter is therefore **not** enabled by replacing `llm.ts` or adding a key. Review the minimal provenance-contract/schema, trusted service/credential and policy changes together under separate authorization, preserving version pinning and production mock rejection. No such change is made by 7A.

- Verify the exact model/endpoint supports the required strict structured-output mode and SDK helper/version. Check closed objects, integer score enum, array bounds, optional/nullable fields, discriminated inputs and schema dialect restrictions. Our small runtime validator is not proof of provider-schema compatibility.
- If the SDK needs a wire-schema conversion, make it explicit and versioned; validate the returned domain shape again. No extra correction fields can enter Stage 1, and no new score can enter Stage 2. Handle refusal/incomplete/truncation, malformed/empty replies and unsupported metadata as typed failures.
- Treat untrusted sentence/context/evaluation text as data; do not interpolate it into instructions, follow URLs, expose prompts, or grant tool execution. Test real-model injection-shaped cases after approval; current fake tests prove channel separation only.
- Verify requested storage/privacy controls against actual current SDK/API behavior and account terms. A setting such as disabling response storage, where supported, is not automatically a promise about all logging, abuse-monitoring retention or training. Record documentation URLs, verification date and limitations at that time. This document makes no current retention guarantee.
- Persist the actual returned model/provenance, prompt/rubric/schema versions, request IDs and returned token usage. Distinguish request duration from total claim duration and unavailable usage from zero. Avoid sentence/raw-prompt/provider-error dumps in telemetry. No current latency/cost capability is implied beyond existing metadata.
- Preserve persist → claim → external call → trusted commit → read-back. Official output exists only after commit. Use the stored first evaluation and write-once learner choice for correction; never regrade. Day +7 has Stage 1 only and AI-independent review completion.

## Gate Q2 — Retry, usage and cost controls: BLOCKED

Approve an explicit stage policy before calls. Disable SDK implicit retries unless every underlying network attempt is accounted for within the approved cap and monetary reservation. Define which timeout/network/429/5xx responses permit bounded retry and any approved backoff; refusal, invalid output and configuration failures cannot silently loop. Stop on aggregate limits or cancellation. A request must not exceed the hosting deadline or outlive its commit lease without fencing.

Verify then-current official pricing for the exact snapshot, units, currency, token classes/cached-token treatment and any other chargeable features. Record dated price evidence; **no prices are supplied here**. Bound maximum input and output cost conservatively before claim. Reconcile returned usage and actual charge evidence afterward without refunding uncertain calls optimistically. Current SQL counts every reservation, including failed/expired calls, conservatively; it is not an actual-bill calculator. Test under-reservation detection and refuse unknown pricing/configuration before enabling live claims.

Budgets must cover explicit retries and uncertain successes, including a provider success whose database result could not be confirmed. One accepted DB outcome does not guarantee exactly-once billing. Record call/request counts, attempts by stage, tokens when known, reserved versus observed cost and remaining allowance. Fail closed for missing approval, price, limit, policy or usage/accounting assumptions. Mock values (100 calls, four attempts, 200 ms/800 tokens, zero cost) are synthetic and cannot become live defaults.

## Gate Q3 — Adjudicated golden set: BLOCKED

Use [the review package](../evals/review/README.md). Current status is **0 approved golden labels**. Require a competent reviewer, independent second review of ambiguous cases and documented adjudication. Freeze reviewed input/label hashes and unresolved exclusions. Do not evaluate agreement against fixture output masquerading as human truth. Keep 28 ordinary Stage 1 candidates, eight correction cases and four software faults distinct; expand with reviewed holdouts as coverage requires.

## Gate Q4 — Controlled real-model run: NOT RUN

Run only after Q0–Q3 and an explicit paid-run authorization. Preflight the exact model, versions, request allowance, monetary allowance, reviewer availability and stop switch. Confirm no production learner/session is mutated. Evaluate the frozen set through the future approved adapter; retain sanitized, immutable reports and actual usage/cost evidence. Repeatability tests, if desired, also consume the approved allowance; do not assume a single run proves deterministic linguistic quality.

Report at least these independent measures:

| Measure | Definition and treatment |
| --- | --- |
| Exact score agreement | Number matching adjudicated original score / eligible adjudicated Stage 1 cases. Report n/N, per-score confusion matrix, purpose breakdown, unresolved exclusions and failures separately. |
| Severe reversal | Any adjudicated 0 predicted 2, or adjudicated 2 predicted 0. Show each case and rationale, not just an aggregate rate. |
| Bias/inflation | Direction of ordinal disagreements and per-score recall; inspect simplicity, unrelated grammar, alternative meanings, mixed language and ambiguity. |
| Hint quality/leakage | Human review of both reason and hints for useful directions, exact replacements, complete/paraphrased repairs and source echoes; include zero-hint score-2 behavior. |
| Correction meaning preservation | Human check of intent, negation, facts, tense, agency, named entities and unnecessary sophistication. Judge natural/minimal repair separately from stylistic preferences. |
| Learner-step responsiveness | Partial versus successful second attempts acknowledged appropriately; inability is not a successful second attempt; score-2 acknowledgment preserves the exact primary original. |
| Contract/reliability | Invalid/refused/incomplete/timeout rates, p50/p95 with sample counts, attempts and tokens/cost. Valid JSON alone cannot pass educational quality. |

The kickoff's **100% binary software-contract pass**, **approximately ≥80% exact score agreement**, **zero severe 0↔2 reversals in the reviewed critical set**, and **zero complete-sentence Stage 1 leaks** are **provisional calibration targets**, requiring owner acceptance with real labels, sample sizes and an approved critical set. They are not achieved evidence or statistical guarantees. Human-reviewed meaning preservation is required; no unapproved numerical tolerance is invented for semantic failures.

Reject a model/configuration despite valid JSON if it leaks answers, changes intended meaning, regrades Stage 1 during correction, invents errors for acknowledgment, ignores valid alternative meanings, follows injection instructions, repeatedly produces severe reversals/bias, violates privacy/usage controls, exceeds budgets, or cannot support the required output contract. Preserve failed run evidence. Any remediation/version change requires a new reviewed run; never rewrite accepted learner scores to improve benchmark results.

## Gate Q5 — Separate release decision: BLOCKED

Owner sign-off must name the frozen model/configuration, adjudicated dataset, actual report, costs, unresolved limitations and approved use. Software/mock acceptance, educational quality approval, paid-run authorization and hosted/Git authorization are separate decisions. Until then keep the unavailable provider stub and empty database policy. Do not claim Slice 03 is production-ready from mock passes.
