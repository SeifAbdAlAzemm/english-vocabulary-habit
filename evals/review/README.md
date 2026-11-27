# Human review package — coach.review-package.v1

Status: **40 synthetic candidates, 0 human-reviewed cases, 0 approved golden labels**. No reviewer identity, date or sign-off has been invented. Source dataset is `coach.candidates.v1`; its SHA-256 is recorded in `candidates.v1.json`.

- `REVIEW_WORKSHEET.md`: first-pass worksheet without the proposed labels/outputs. Stage 2 necessarily includes its supplied synthetic first-stage context, clearly marked unapproved.
- `candidates.v1.json`: exact inputs, context, provisional original score/rationale, proposed hint behavior, correction expectations, ambiguity flags and blank human-review/adjudication fields.
- `synthetic_fault_output` in that JSON preserves the four injected invalid outputs for safety review; these are rejection examples, never desired linguistic responses or golden labels.
- `../GRADING_GUIDE.md`: approved 0/1/2 anchors and review dimensions.

The set has 28 ordinary Stage 1 cases, eight Stage 2 cases and four deliberately invalid provider-output cases. Thus 36 are linguistic candidates; the four output faults belong to software rejection tests, not the score-agreement denominator. A Stage 2 proposed original score is copied from its supplied **synthetic** accepted-evaluation context; it is not a new grade or human approval. Day +7 cases assess target usage separately from independent authorship. A historical copied sentence can be linguistically correct without certifying independence.

## Review procedure

1. The product owner appoints a competent English reviewer and records identity, relevant language-teaching competence, date/timezone, dataset/rubric version and conflict-of-interest notes in a separately versioned review artifact. Do not edit this generated unreviewed package to imply sign-off.
2. Review the worksheet before opening proposals. Independently assign 0/1/2 to each eligible original: missing/wrong usage = 0; understandable target usage needing a meaningful repair = 1; appropriate/natural target use = 2. Simplicity and unrelated grammar do not lower target-use scores. Record rationale and acceptable alternatives.
3. Identify context needed and allow `unresolved` rather than forcing a score. Prioritize cases 08, 09, 14, 15, 21–23 and 36 for ambiguity/collocation review. These priorities are review recommendations, not assertions that their provisional labels are correct.
4. A second competent reviewer independently labels ambiguous/borderline cases; review the rest too where practical. Record both scores and rationales. An appointed adjudicator resolves disagreements with reasons; do not average ordinal scores or erase dissent. Unresolved cases stay out of exact-agreement denominators and are reported separately.
5. Separately review reason relevance, hint usefulness and leakage, minimal correction, intended meaning, and responsiveness to the second attempt. A correct score with a leaking hint fails that dimension. Score-2 acknowledgment requires the exact original primary version and a useful explanation. Optional grammar discussion cannot rewrite the first grade.
6. For cases 37–40, inspect the injected contract fault and expected rejection separately. Do not feed intentionally invalid outputs to a future model as desired responses. Case 40's supplied score-2 context is not a human label.
7. Publish an immutable **new** reviewed-label artifact with case IDs, original-input hashes, reviewer/adjudicator identities/status, timestamps, accepted scores/alternatives and unresolved exclusions. Keep synthetic provenance. Have the owner approve the reviewed dataset version before treating it as golden. Preserve this provisional package and previous evaluation reports.
8. Compare future model output against adjudicated labels only, blind reviewers to model identity where practical, and review severe disagreements individually. Add disjoint holdout cases if prompts are tuned against these examples. Forty examples are a starting set, not a statistical guarantee or comprehensive dialect/context coverage.

All review fields in this package remain null/`not_reviewed`. There is no automatic promotion path. Human work and the later approved real-model run remain **BLOCKED** pending appointment, adjudication and authorization.

## Offline verification

`npm run eval:offline` exercises the existing deterministic exact-fixture harness. Its report must retain `human_reviewed: 0`, educational quality `not_run` and null educational measures. `--real` is deliberately refused. A provider key cannot turn it into a billable run. This package does not change any fixture score, rubric, prompt, model version or learner evidence.
