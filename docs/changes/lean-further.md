# Lean further towards the own drifts

The last step in `lean.js` prices distance from the previous answer at `RATE` per unit of mean distance so far. This keeps
the book from leaning as far toward the own drifts as the drift estimates justify. Halving that price lets it lean further,
while raising whole-book risk aversion `WHOLE` from 40 to 60 keeps the extra distance in the lowest-risk directions and
holds turnover down.

Measured on the 32 public samples against head 4f3773c: Sharpe 10.67 to 12.00, delta +1.33 (SE 0.18), book move 0.084 of
the 0.10 limit, delta at doubled costs +1.07, turnover 0.98x, positive on both 16-path halves (+1.70/+0.98). The samples
are in-sample.
