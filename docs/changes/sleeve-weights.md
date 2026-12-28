# Fresher drift posterior, a fair-value deviation term, and sleeve reweighting

Three changes, all aimed at the same reading of the samples: the joint book's
drift opinion was too persistent and too large, so it held stale positions at
too much gross and paid for the turnover.

1. `strategy/drift-phases.js`: `FADING` 0.0005 -> 0.008 per hour. Old hours
   now say much less about today's drift (half-life about 87 hours instead of
   about 58 days), which also shrinks the posterior mean toward zero because
   the effective sample is smaller.
2. `strategy/joint-book.js`: a fair-value deviation alpha in the forecast.
   Each symbol's market-adjusted log price is compared with its own 96-hour
   exponentially weighted average; the expected return gets
   `-0.0002 * deviation` per hour. `AVERSION` 38 -> 20 keeps mean gross above
   the 0.5 floor after the shrinkage above.
3. `strategy/index.js`: `OUTER_HEAD_W` 0.3 -> 0.5, `ANCHOR_W` 0.35 -> 0.5,
   `RAW_HEAD_W` 0.5 -> 0.35 (more weight on the anchor sleeve and the joint
   book, less on the raw challenger blend).

Public samples (32 paths, tools/backtest.mjs): Sharpe 6.99 vs head 6.70,
delta +0.291 (SE 0.096, rho 0.988), mean gross 0.534, turnover 0.91x head,
delta at double costs +0.386, peek ic_hour 0.005. The gain is positive on
both 16-path halves (+0.26 / +0.33) and on transformed copies of the samples
(mirrored prices +0.23, start shifted by 6/12 hours +0.17 / +0.11, scored
window started 24 hours earlier +0.30).

Honest caveat: this is still in-sample and the point delta is under the
acceptance margin (0.335), before the 4.25-SE requirement. On a home-made
synthetic generator (regime-switching volatility, constant per-path drifts,
fair-value and pair-spread patterns at the documented strengths) the same
change loses about 0.3 of Sharpe against the head, because there the drift
really is constant and the extra shrinkage only gives up alpha. Which world
the hidden prior is closer to is the open question; the samples, including
their transforms, say the fresher, smaller drift opinion is better.
