# Anchor-led reference book with a wider no-trade band

One recalibration of how the reference book is built and traded:

- The daily reference is the anchor sleeve alone (`ANCHOR_W = 1`), with no
  weekly momentum mixed into it (`ANCHOR_MOM = 0`) and a slightly stronger
  risk aversion in its QP (`ANCHOR_GAMMA = 15`). The anchor's drift estimate
  is the steadier of the two daily sleeves; blending in the primary sleeve
  and the momentum book dilutes it and adds turnover.
- Execution trades the full step to target (`STEP_DAY = 1`) but only outside
  a wider no-trade band (`BAND = 4.5` times the symbol's cost), enters more
  slowly at the start (`STEP_INIT = 0.4`), and penalises the JITOSOL/SOL
  legs less (`JS_MULT = 0.7`): with proportional costs the optimal policy
  refrains from trading inside a no-trade region around the target, and
  small rebalances are the ones least likely to cover fee, slippage and
  pool impact.
- The joint book trusts the reference more and the forecast less
  (`REFERENCE = 75`, `AVERSION = 15`) and asks a trade to earn its cost
  over a shorter hold (`HOLD = 55` hours).

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample): candidate
Sharpe about 7.31 against the head's 6.70, a gain of about 0.61 against a
margin of 0.335, positive on both 16-path halves and on the mirrored
samples, with the gain still positive at doubled costs and mean gross
exposure about 0.62. The samples are in-sample; the desk decides on fresh
paths from its hidden prior.
