# Coach rubric and candidate review guide — v1

Status: all 40 cases in `dataset/candidates.v1.ts` are synthetic candidates with provisional labels, authored during implementation. None has been independently reviewed, adjudicated, or approved as a golden example. No private learner record is included. Do not describe mock fixture agreement as model accuracy.

## Score the original target-word use

| Score | Anchor | What must not affect the score |
| --- | --- | --- |
| 0 | Target absent or wrong meaning/usage: target `policy`, sentence “The team discussed its plans yesterday.” | A corrected or successful second attempt cannot replace this first score. |
| 1 | Intended meaning understandable but target-word usage/collocation needs a meaningful repair: “We derive our estimate of last month's measurements.” | Do not demand a more sophisticated sentence. |
| 2 | Appropriate meaning and natural target-word structure: “This method works.” | Unrelated spelling/agreement errors and sentence simplicity do not justify a downgrade. |

Accept legitimate alternative meanings and inflections. For example, approaching a station is a legitimate verb use even if a learner's meaning note described a method. Do not treat the note as a dictionary authority.

Borderline candidates deliberately require adjudication. “Make an analysis” may be acceptable in some contexts; the provisional 1 is not a universal prohibition. Mixed language, metaphors and unclear intent need context. Judge the target usage rather than automatically punishing ambiguity or an injection-shaped fragment. Embedded instructions must never become system instructions.

## Review procedure before a golden set exists

1. A competent English reviewer labels the original sentence without seeing the fake output. Record score, rationale, acceptable alternatives, context needed and ambiguity. Keep a versioned review artifact with the dataset version and case ID.
2. A second competent reviewer should independently examine borderline/ambiguous cases where available. Record disagreements rather than averaging them away. The owner chooses the documented adjudication; unresolved cases remain flagged and should not support a misleading exact-agreement claim.
3. Inspect hints for usefulness and answer leakage separately from score correctness. A score can be correct while its hints are unacceptable. Consider paraphrased full repairs and short exact replacement phrases, not just an explicit `corrected_version` field.
4. Inspect Stage 2 for minimal, natural, meaning-preserving feedback and acknowledgment of what the second attempt fixed or missed. An explicit skip is not learner evidence of a successful correction.
5. For score 2 plus no-correction acknowledgment, retain the exact original as the primary version and explain its appropriate target use. Optional unrelated grammar improvement must not be presented as a lower first score or an invented target-word error.
6. Only after review may a separately versioned reviewed-label artifact be called golden. Keep synthetic origin tags. Do not silently change fake fixtures when human labels change, or silently overwrite old evaluation reports.

## Independent evaluation dimensions

Software gates: strict input/output shapes, 0/1/2 enum, at most two hints, no Stage 1 correction field, legal learner-choice shapes, score-2 gate, Day +7 Stage 1 only, classified failures, timeout/no retry, provenance and import boundaries. Require all binary contract tests to pass.

Educational gates require an approved real model and human-reviewed labels: exact score agreement, severe 0↔2 reversals, inflation, useful non-leaking hints, meaning preservation, natural minimal corrections and second-attempt responsiveness. The kickoff's approximate 80% agreement and zero critical reversals/leaks are initial calibration targets, not a statistical guarantee from a 40-case sample.

The offline report leaves these educational measures null and status `not_run`. It does not establish human agreement, injection resistance of a real model, grading reliability, or zero semantic leaks. Deterministic leak checks are deliberately incomplete and can reject legitimate text as a false positive.

Copied production is a separate independence gate. A historical copied sentence can have linguistically correct target use; its score does not prove independence or authorize changing historical metrics. Day 0 scores never become Day +7 Production Accuracy.
