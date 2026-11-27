# Slice 03 — Milestone 2 hardening and verification

Date: 20 November 2026. Scope: manual findings A, B and C only. Milestone 2 remains pending the owner's final manual acceptance. No Milestone 3 work was started.

## A — Session draft preservation: confirmed defect, fixed

The deployed Slice 02 `save_session_word` is a single-word save: it inserts the original word and clears the entire draft with `draft='{}'` in one transaction. Its caller, the current Session Editor, then navigates to My Words. That existing interface was not changed.

The new Slice 03 `save_learning_word` wrapper previously restored only `jsonb_build_object('learning', learning)` after calling that legacy function. This preserved the optional paragraph but lost other top-level state. The actual editor stores `draft.review` with a key, attempt ID and unsubmitted sentence, and copies the complete draft during local/cloud recovery. Future wizard metadata must also survive. The wrapper could therefore erase required unsubmitted work.

The new regression reproduced loss of `review`, `wizard` and `recovery` objects before the correction.

### Correction to the unapplied migration

In `20261120000100_vertical_slice_03_persistence.sql`, `save_learning_word` now:

1. Retains the full locked session draft after merging the validated learning timezone/exceptional-consent metadata.
2. Removes known word-input fields and the top-level word `stage` only when `draft.id` matches the word being saved. That consumed word must not return as an editable first attempt on recovery.
3. Preserves unrelated keys and all nested learning/review/wizard/recovery state.
4. Preserves an unrelated unfinished word draft when its ID differs, and preserves an unassociated draft when no ID exists rather than guessing that it was consumed.
5. Restores this remaining draft after the legacy save, within the same transaction and parent-session lock. No intermediate empty draft is visible to another transaction.

The deployed legacy function and both deployed migration files remain unchanged. Existing lost-response behavior returns an already-saved word before draft mutation; the regression verifies that newer work entered after the first save survives a stale-version retry unchanged.

New coverage runs in both PGlite and native PostgreSQL: matching/different/missing draft IDs, multi-field recovery, optional paragraph, consumed field removal, retained unknown metadata, and post-save edits followed by an identical lost-response retry.

## B — Unrelated workflow revisions: confirmed defect, fixed without weakening quotas

`coach_claim` physically updates all workflows for the owner while holding an owner-scoped transaction advisory lock. `guard_workflow` previously incremented `revision` on every UPDATE, even when no logical field changed. Claiming A, including a retry, therefore advanced B's revision and could invalidate an optimistic revision predicate without any change to B's learner evidence or accepted result.

The regression reproduced B advancing from revision 2 to 4 after an A claim and retry. Its full-row comparison failed before the correction.

### Correction to the unapplied migration

`guard_workflow` now compares the old/new rows excluding `revision`. A meaningful change advances the revision once; a no-op write retains the existing logical revision. The trigger still returns NEW and the UPDATE still executes physically. It does not return NULL to skip the update. Real learner choices, accepted-result links and reveals continue to advance the revision.

The owner-wide UPDATE, advisory lock, quota queries and claim uniqueness constraints remain in place. Only its explanatory comment changed in `coach_claim`; its quota synchronization was not narrowed to the requested workflow.

### Safety proof and retained tradeoff

- At READ COMMITTED, concurrent claims on different workflows share the owner lock. The winner reserves the sole permitted daily call; the other returns `budget_exhausted`. Both workflow rows remain logically unchanged by those claim-only operations.
- At REPEATABLE READ and SERIALIZABLE, a transaction that established its snapshot before a competing workflow's claim still encounters the physical coordinator write conflict and receives SQLSTATE `40001`. Retrying with a fresh snapshot sees the exhausted owner budget. This verifies that unchanged values were not used to eliminate the MVCC fence.
- The unrelated-workflow regression compares B's entire row before/after A's claim and retry, verifies a conditional revision predicate still matches, and verifies B's subsequent real learner choice increments its revision exactly once.
- Existing same-workflow claim/commit, competing learner-choice, expiry/stale-commit and completion races still pass.

Intentional limitation: physical owner-wide locks and MVCC writes remain. Higher-isolation transactions can still require a serialization retry, including for a physically touched unrelated workflow. This pass removes false logical revision changes; it does not claim lock-free independent workflows or remove the shared-budget coordination cost. No fifth table, new ownership model or quota-policy simplification was introduced.

## C — Local Auth/API connectivity: currently available; runtime regression passed

Read-only diagnosis distinguished the layers:

| Layer | Observed evidence |
| --- | --- |
| Local environment | Docker context is the local Windows named pipe. Container names match the configured local Supabase project. No hosted URL was used. |
| Docker services | Database, Auth and Kong report healthy. REST is running and has no Docker healthcheck; health was not inferred from that alone. |
| Published ports | Kong publishes Windows port 54321 to container port 8000; PostgreSQL publishes 54322 to 5432. |
| Windows listeners | Ports 54321/54322 have Docker backend and WSL relay listeners. |
| Host HTTP reachability | Auth health returns HTTP 200 via `127.0.0.1`, `localhost` and IPv6 loopback. Probes bypassed HTTP proxies. |
| Internal Auth availability | The Auth container's own health endpoint and the gateway container's request across the local container network both return the GoTrue health response. |
| Actual test configuration | The unchanged runtime helper obtains CLI status privately, verifies HTTP loopback port 54321, and requires both public and local administrative configuration. Node fetch with that configuration returns HTTP 200 for Auth health, Auth settings and REST. No keys or learner response bodies were printed. |
| Authenticated application | The unchanged runtime suite successfully creates disposable local learners, signs in through the real application, exercises all nine child scenarios, and completes cleanup. |

No network setting, endpoint, credential, container configuration or runtime-harness configuration was changed to obtain this result. The earlier TCP refusal/fetch failure is not reproducible in the current environment. Its historical root cause cannot be conclusively assigned from the current evidence; no claim is made that a particular Docker restart, binding fix or credential change resolved it.

The read-only local migration list still contains only `20261114000100` and `20261114000200`. The runtime test therefore verifies connectivity and previously accepted Slice 01/02 behavior against the existing local application schema. It does not claim browser integration of the new Slice 03 RPCs. The corrected migration was applied only to disposable database-test environments.

## Final verification

Node test counts include enclosing parent tests. All final successful suites had zero failed, skipped or cancelled tests.

| Command/check | Actual result |
| --- | --- |
| Initial focused regression before fixes | Both A and B reproduced as failures; existing contract cases continued to pass. |
| Focused coach tests after fixes | 18 passed, including upgrade preservation. |
| `npm test` | 69 passed. |
| `npm run test:concurrency` | 38 passed, including new A/B coverage and explicit READ COMMITTED cross-workflow race; higher-isolation budget tests passed. |
| `npm run test:database:local` | 1 passed; real local Supabase roles and zero strict schema errors/warnings. |
| `npm run test:runtime` | 10 passed: nine authenticated browser scenarios plus their parent. |
| `npm run lint` | Passed, zero warnings. |
| `npm run typecheck` | Passed. |
| `git diff --check` | Passed; new/untracked file whitespace and conflict markers also checked. |
| Deployed migration comparison | No diff in either deployed migration. |

Database resets/truncations were confined to the pre-existing test harnesses' generated in-memory databases, ephemeral native clusters and generated local Supabase test databases. The existing local application database was not reset or migrated. Browser tests created and removed their own generated learners; existing learner data was not edited. No hosted connection, live provider call, dependency installation, Git commit or push occurred.

## Files changed in this focused pass

- `supabase/migrations/20261120000100_vertical_slice_03_persistence.sql`: the two functional corrections above, plus synchronization comments. This is the existing unapplied Slice 03 migration, not either deployed migration.
- `tests/helpers/coach.mjs`: A/B regression cases shared by PGlite and native PostgreSQL.
- `tests/concurrency/postgres.test.mjs`: explicit READ COMMITTED cross-workflow budget/revision race.
- `docs/Vertical_Slice_03_Milestone_02_Hardening_Report.md`: this report.
- `docs/Vertical_Slice_03_Milestone_02_Implementation_Report.md`: follow-up status/link; initial failed runtime evidence retained as historical results.

Other pre-existing working-tree changes from Milestone 1/2 remain untouched by this pass. Application UI, server actions, provider configuration and deployed migrations were not changed.

No current A/B/C verification blocker remains. The retained owner-wide MVCC coordination cost and unproven historical cause of the old connectivity failure are limitations, not hidden claims of fixes. Final Milestone 2 acceptance remains the owner's decision. Stop for manual review; Milestone 3 is not authorized. No qualifying new Next.js framework feedback issue was observed.
