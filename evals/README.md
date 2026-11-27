# Offline coach evaluation

Run `npm run eval:offline` to print a deterministic JSON contract report. It uses only the fake provider and does not read API keys, call a network service or persist production state.

Save the report explicitly:

```powershell
npm.cmd run eval:offline -- --out evals/reports/offline-contract.v1.json
```

Use `npm.cmd` when forwarding flags from PowerShell, whose `npm.ps1` wrapper can consume the `--` separator. A direct alternative is `node --experimental-strip-types evals/run.ts --out evals/reports/offline-contract.v1.json`. On other shells, `npm run eval:offline -- --out ...` is suitable.

The report includes dataset/engine/prompt/rubric/schema versions, per-case outcomes, mock provenance, provisional-label counts and an explicit educational-quality `not_run` section with null measures. Latency and timestamps are omitted so repeated runs yield identical report bytes. Engine calls still return actual monotonic latency in their own metadata.

There are 28 ordinary Stage 1 candidates, eight Stage 2 candidates and four intentionally invalid provider-output probes. The probes test rejection paths; they are not independent model-quality observations. Each fake provider is bound to one explicit fixture. Unknown inputs fail as configuration missing, never as a made-up grade. Fixture output fields and provisional score labels are separately supplied in the dataset; neither is an approved human label.

`node --experimental-strip-types evals/run.ts --real` exits with code 2 before evaluation. There is no live adapter, provider SDK or automatic credential discovery. Later, after separate owner approval, an adapter can implement the engine's single `CallStructured` function and extend the current mock-only provenance contract under version review. The reusable `runContractCases` callback is an opt-in extension point for invoking an approved engine against cases; it is not wired to the CLI or a provider here. A real quality report must additionally use reviewed labels, reviewer judgments, actual model/usage and approved budgets; this software-contract report must not be relabeled as educational quality.

Review cases using [GRADING_GUIDE.md](GRADING_GUIDE.md) before creating a golden dataset. No live model snapshot, production timeout, spend limit, paid evaluation allowance or reviewer is selected by this milestone.
