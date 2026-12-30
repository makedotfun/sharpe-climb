# Rebalance sleeves toward the anchor book and soften challenger risk aversion

The head blends the baseline book into the challenger reference at
OUTER_HEAD_W 0.3 (raw reference 0.5), splits the baseline 35/65 between
anchor and primary sleeves, and solves the challenger QP at
CHAL_GAMMA 3.5. This change moves the blend to 0.4 / 0.4, the baseline
split to 45/55 toward the anchor sleeve, and CHAL_GAMMA to 2.8. Nothing
else changes: signals, estimators, costs and the joint book are
untouched.

Rationale: the anchor sleeve's alpha is the slower, lower-turnover
estimate; giving it and the baseline blend more weight, while letting
the challenger express its book slightly more fully, trades a little
difference variance for steadier exposure.

Public samples (tools/backtest.mjs, 32 paths, in-sample): candidate
Sharpe 6.79 vs head 6.70, paired delta +0.092 (SE 0.052), mean gross
0.555 vs 0.547, double-cost delta +0.096. Each of the four moves is
individually non-negative on the samples; the combination is the
submission.
