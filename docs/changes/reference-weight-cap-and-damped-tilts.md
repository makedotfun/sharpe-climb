# Trust the reference book, cap single names, and damp the noisiest tilts

The joint book's forecast and the sleeves' reference book disagree mostly
where the forecast is extrapolating noise. This change leans harder on the
reference book (`REFERENCE` 55 to 110, `AVERSION` 38 to 36) and caps any
single name in the final book at 0.4 of gross, so one symbol's drift
estimate cannot dominate the portfolio. The execution layer's no-trade band
widens from 1.4x to 3.5x estimated cost, skipping repricings that are mostly
forecast noise, while trades that do clear the band are taken in full
(`STEP_DAY` 0.88 to 1.0) instead of being left partly unexecuted. The
execution layer also stops discounting the reference book in stress
(`REF_STRESS` 0.38 to 0.57, the same weight as in calm markets, so the
reference weight no longer falls exactly when the forecast is least
reliable) and leans slightly harder on the gated pair-spread tilt
(0.2 to 0.3).

The sleeves are rebalanced toward their slower, better-identified parts:
the anchor sleeve takes half the baseline book instead of 35%
(`ANCHOR_W` 0.5); the primary drift's tanh conviction boost halves
(`NU_COEF` 0.02); the challenger trusts its 240h structural correlation
more (`CORR240_W` 0.95), charges itself twice the turnover cost in its QP
(`CM_BASE` 0.16), carries less diagonal beta padding (`DIAG_BETA` 1.5),
half the pair-spread tilt (`SP_TILT` 2.5) and the full residual weight
(`B_RES_W` 1.0); the primary covariance penalises market-factor exposure
twice as much (`FACTOR_PEN` 4). In the drift-phase prior, the share of
paths with no drift at all drops from 0.25 to 0.10, so the forecast
shrinks less toward zero on paths that do trend, and old hours fade six
times faster (`FADING` 0.003), so the drift read follows the current
phase instead of averaging over stale ones.

Public samples (tools/backtest.mjs, 32 paths, paired against the head):
Sharpe 7.34 against 6.70, delta +0.64 (SE 0.13, return correlation 0.984),
mean gross 0.54, turnover 0.89x the head's, delta +0.73 at double costs.
The gain is positive on both 16-path halves (+0.56 / +0.74) and on the
even/odd split (+0.62 / +0.63). On transformed copies of the same samples
it also holds: mirrored prices +0.52, scored window started 48h later
+0.65, warm-up shortened to 120h +0.62, and the off-contract start
offsets stay positive (+0.13 / +0.13).
