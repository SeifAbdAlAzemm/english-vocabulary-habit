# Local real AI Coach — personal pilot

> **Operational status — 2 December 2026:** This guide records the original Local pilot, now a protected historical archive. Its Docker/startup procedures and original Local credentials are not the current real-use setup. Use the [current README](../README.md) for Hosted-backed local operation and its protected operator prerequisite. The retained acceptance scripts can modify learner workflows and contact providers; they are not routine regression tools and require separate authorization. Retain this guide and its safeguards for historical/recovery context. Historical results and evidence references remain unchanged; the private maintenance crosswalk records relocated artifacts. No original Local migration/import or transfer to Hosted is implied.

Compatibility candidate: [current transition and target controls](Slice_03_Hosted_Compatibility.md). Historical setup below remains recovery evidence; new startup does not provision, approve or enable AI.

This document records the original Baidu-only private pilot through OpenRouter using the existing `openai@7.55.0` SDK. The subsequent accepted Admin configuration and daily allowance supersede its fixed model and ten-attempt limit; see [current Admin usage and local setup](Admin_AI_Configuration.md). Feedback remains AI-generated and potentially imperfect, not human-validated educational quality or production approval. Historical acceptance scripts are not routine verification commands and require separate approval before any live generation.

## Use the application

From the repository root in PowerShell:

```powershell
node --experimental-strip-types scripts/pilot-local.mjs start
```

Open **http://localhost:3004**. Read `COACH_PILOT_EMAIL` and `COACH_PILOT_PASSWORD` locally in the Git-ignored `.env.pilot.local`. Never paste that file or its API keys into chat or source control. The launcher overrides the saved application's Supabase environment with the verified local API at `127.0.0.1:54321` and removes the OpenAI key from the child environment.

Docker Desktop and the existing local Supabase stack must be running. If stopped:

```powershell
docker desktop start
npx --no-install supabase start -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit
```

The second command starts the existing local project; it does not reset the database. No additional migrations are part of this pilot.

Stop with **Ctrl+C** in the launch terminal, or from another terminal:

```powershell
node --experimental-strip-types scripts/pilot-local.mjs stop
```

Restart with the same `start` command. `stop` checks the recorded process belongs to this repository's Next.js server on port 3004. It leaves the database, evidence and counters intact. `start` does not reset or increase the allowance.

Check usage without generating feedback:

```powershell
node --experimental-strip-types scripts/pilot-local.mjs status
```

For emergency disablement, use `disable` instead. This sets both the application sentinel and disabled database policy; ordinary restart does not re-enable it.

## Actual acceptance evidence — 26 November 2026

The authenticated wizard saved a new, deliberately synthetic sentence. The real model returned **1/2**, a collocation issue, a concise reason and one hint. An independently entered second attempt addressed the preposition. The accepted correction and explanation were saved through the existing gates. Exact local learner submissions, raw provider evidence and screenshots are intentionally excluded from the repository.

Direct authenticated reads of `coach_calls`, `coach_results` and the application snapshot hid the correction before explicit reveal. Reload and sign-out/sign-in preserved the original sentence, first score, learner choice and revealed correction. The regular one-word session completed through the existing quick-recall and database completion gates, with the planned target remaining two. The older unfinished draft was explicitly closed through the UI, preserving its original sentence and history; its due reviews were checked before new acquisition.

Raw result/provider-cost evidence and screenshots remain in the private, ignored `test-results/` directory; they are not distributed with this source checkpoint.

**Four of ten free attempts are recorded; six remain.** Two earlier requests were rejected because this endpoint requires reasoning and the initial adapter attempted to disable it. The accepted evaluation and correction each reported **USD 0** through OpenRouter's generation metadata. The rejected requests have no reported token/cost usage. The two successful calls used 916 input and 612 output tokens combined. Metadata/authentication requests are not generation calls.

The earlier OpenAI request remains failed with its unchanged **USD 0.40 reservation**. No further OpenAI request was sent. Its implementation is retained but cannot be selected by the current launcher/service.

## Safeguards and limits

The existing private policy function serializes its lifetime count using the same owner transaction lock as claims. All `openrouter/baidu` attempts count, including failures and expired claims, across restarts and UTC dates. No tables, RPC signatures, grants, reveal rules or migration files were changed. The paid and free ledgers remain separate.

Each generation rechecks uncached public route metadata. Requests pin the exact free model and Baidu provider, require schema parameters, prohibit fallback, and set maximum input/output/request prices to zero. SDK retries are zero. The free configuration allows at most ten explicit stage attempts, further constrained by the **ten-total** cap; this is not an automatically renewing daily quota.

The endpoint's mandatory reasoning is allowed, with a 4,096-token total output ceiling, 30-second engine timeout, 60-second claim lease and 16-KiB serialized request limit. Reasoning content is never returned as learner feedback. Existing final-output bounds, rubric, prompts and local semantic validation remain authoritative.

Only synthetic, non-sensitive linguistic input was sent. The owner accepted Baidu's stated retention limitation. No zero-retention guarantee is claimed. Model availability and output quality can vary. One accepted optional alternative was the unhelpful value `x`; it is preserved as returned rather than silently rewriting accepted evidence. The main assessment, correction and explanation were usable, but this example does not establish educational accuracy.

## Focused changes

- Added the OpenRouter adapter and offline transport tests.
- Extended local pilot configuration, private policy configuration and server provider selection; retained the OpenAI adapter and corrected its SDK error request-ID property.
- Updated the local launcher with free-only setup/preflight, usage reporting and verified stop/restart handling; disabled the old paid acceptance command.
- Added the explicit free browser acceptance script and native lifetime-budget races.
- Corrected acceptance synchronization to wait for a new claim instead of a previous transport failure. No assertions were removed.

No Hosted Supabase change, database reset, new dependency, new migration, deployment, Git commit or push occurred.

## Verification

| Check | Actual result |
| --- | --- |
| Unit/database-in-memory contracts | 145 passed, 0 failed/skipped |
| Native PostgreSQL concurrency | 47 passed, 0 failed/skipped |
| Real Supabase roles and strict SQL checks | 1 passed, 0 failed/skipped |
| Authenticated disposable runtime | 47 passed, 0 failed/skipped, including Day +7 AI-outage independence |
| Deterministic offline evaluation | 40 passed; no human-approved golden labels claimed |
| Lint, typecheck, production Turbopack build, diff whitespace | Passed |
| Actual owner browser journey | Passed; real evaluation/correction, SQL reveal gate, completed session and sign-in recovery |

Meaningful intermediate failures were retained: an initial new test harness passed provider settings into the pure engine options and was corrected; the old SDK error request-ID field was corrected to the installed SDK's `requestID`; the first two real free requests rejected disabled reasoning. Two premature browser retry checks read the preceding failure before dispatch and created no new attempts. The acceptance script now waits for the new claim. No failed attempt or accepted output was deleted or rewritten.

Files added/changed for this free integration: `src/features/coach/openrouter-provider.ts`, `pilot-config.ts`, `pilot-policy.ts`, `pilot-runtime.ts`, `service.ts`, the one-field correction in `openai-provider.ts`; `scripts/pilot-local.mjs`, `pilot-acceptance.mjs`, `openrouter-acceptance.mjs`; `tests/openrouter-provider.test.mjs`, `tests/concurrency/postgres.test.mjs`; and this guide. Package/dependency files, engine prompts/rubric, Wizard UI and migration files were not changed in this free-provider pass.
