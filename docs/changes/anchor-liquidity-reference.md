# Trust the anchor sleeve, price illiquidity harder, and stop diluting the reference book

Seven constant changes, one theme: the head dilutes its most reliable signals
and under-prices trading frictions.

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 1.0. The baseline book becomes the
  anchor sleeve alone (residual-drift estimator, 144 h half-life, Student-t
  weighting, depth-aware). The primary drift sleeve is the weaker of the two;
  blending it in at 65% costs Sharpe at every weight tested (the gain is
  monotone in `ANCHOR_W` from 0 to 1).
- `strategy/risk.js`: `SYM_DEPTH_BETA` 2.5 -> 7.5. A symbol whose pool depth
  sits below its own average is treated as much riskier, so the optimizer
  avoids names that are expensive to trade right now. This liquidity penalty
  interacts strongly with the anchor book.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 110 and `AVERSION` 38 -> 10.
  The final book shifts toward the reference book's implied returns and away
  from the joint forecast, and gross exposure rises toward the cap instead of
  sitting near the 0.5 floor.
- `strategy/execution.js`: `BAND` 1.4 -> 2.8. A wider no-trade band: fewer
  small repricing trades that cannot earn their cost.
- `strategy/challenger.js`: `CM_BASE` 0.08 -> 0.16 (charge trades more in the
  challenger QP) and `CHAL_GAMMA` 3.5 -> 2 (let the challenger book express
  its alpha more fully once it does trade).

On the 32 public sample paths (in-sample): Sharpe 7.349 vs head 6.700,
delta +0.649 (SE 0.191), double-cost delta +0.750, mean gross 0.638,
turnover 1.08x head, floors pass, deterministic. The delta is consistent
across both 16-path halves (+0.70 / +0.61) and a log-price mirror of the
samples (+0.60), and neighbouring parameter values give similar results, so
this is a plateau rather than a knife-edge fit. No prior assumptions
(drift phases, pair, posterior grid) were changed.
