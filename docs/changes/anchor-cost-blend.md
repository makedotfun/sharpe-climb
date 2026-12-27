# Anchor/cost blend tweak

Four constant adjustments in strategy/index.js, keeping returns highly
correlated with the head (rho 0.9977 on the 32 public sample paths):

- ANCHOR_W 0.35 -> 0.45: more weight on the daily anchor book.
- COST_MULT 0.11 -> 0.14: penalise trading cost more in the optimiser,
  cutting marginal turnover.
- ANCHOR_GAMMA 12.2 -> 8.0: slightly less risk aversion in the anchor QP.
- OUTER_HEAD_W 0.3 -> 0.15: less blending back toward the raw head book.

Local paired backtest on the 32 public samples: candidate Sharpe 6.74 vs
head 6.70, delta +0.039 (SE 0.061), gain stays positive at double costs,
turnover 0.996x the head's, floors pass (mean gross 0.547, invested 99.4%).
