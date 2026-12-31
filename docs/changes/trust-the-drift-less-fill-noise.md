# Trust the drift estimates more, charge more variance to the fill

The head is a stack of sleeves (anchor and primary daily QPs, a challenger, an
execution layer, and a Bayesian joint book). Reading the stack as one estimator,
three of its calibrations pull against each other: the primary drift alpha is
soft-clipped hard and then amplified by an uncapped persistence confidence, the
residual is taken against a mostly equal-weighted market, and the joint book
charges only 11/72 of an hour's variance to the unhedgeable five-minute fill
step while under-weighting own variance. This change rebalances those, on top of
giving the anchor sleeve an even share of the reference book, keeping more
weekly momentum in the primary book, anchoring execution further toward the
baseline sleeves, taking the execution layer's full step (its target already
prices trading costs), and halving the primary JITOSOL-SOL spread tilt, which
is counted in three layers.

- `ANCHOR_W` 0.35 -> 0.5, `PRIM_MOM` 0.06 -> 0.15, `RAW_HEAD_W` 0.5 -> 0.7
  (index.js); `STEP_DAY` 0.88 -> 1 (execution.js); `SP_TILT` 1.2 -> 0.6
  (drift.js).
- `S0_COEF` 0.048 -> 0.096 (drift.js): the tanh soft-clip in `driftAlpha`
  saturates at twice the drift scale, so mid-sized drift estimates keep their
  ordering instead of collapsing to the same capped alpha.
- `CONF_MAX` 2.4 -> 1.2 (drift.js): the shadow-persistence confidence can no
  longer more than double the primary sleeve's aggression on its own track
  record; persistence is evidence, not leverage.
- `BETA_MIX` 0.55 -> 0.3 (drift.js): residuals are taken closer to the
  equal-weighted market return, so a symbol's drift is less contaminated by a
  noisy beta estimate.
- `FILL_NOISE` 11/72 -> 0.3 and `OWN_VARIANCE` 1.38 - FILL_NOISE/3 -> 1.7
  (joint-book.js): more of each hour's variance is charged to the unhedgeable
  fill step and to own shocks, so the joint book sizes positions against the
  variance it cannot diversify away.
- `TRUST` 0.025 -> 0.05 (trend-level.js): each hour hands on twice the share
  of the trend-level log odds, so the regime reading reacts within the scored
  window instead of after it.
- `DIAG_BETA` 2.3 -> 1.2 (challenger.js): the challenger covariance's diagonal
  beta penalty is halved; beta exposure is already charged once through the
  factor term, and charging it again on the diagonal mostly shrinks the book
  toward the exposure floor.

Public samples (tools/backtest.mjs, 32 paths, in-sample): Sharpe 6.97 vs head
6.70, paired delta +0.265 (SE 0.089, rho 0.9938), mean gross 0.509, turnover
0.0027/h (below the head's 0.0030), delta at double costs +0.273. The gain is
positive on both 16-path halves and on mirrored samples (+0.265). On locally generated
synthetic paths from an approximate prior the delta is around zero, so the
sample gain may partly be selection; the direction of each change is the
argument, not the sample figure alone.
