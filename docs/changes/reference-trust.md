# Trust the reference book, shrink the forecast sleeve

The joint book blends two opinions: the reference book of the legacy sleeves
and the prefix forecast (drift phases + pair). This change reweights that
blend toward the reference book (REFERENCE 55 -> 75, AVERSION 38 -> 8, total
aversion roughly unchanged), sizes the book closer to its gross budget
(GROSS_BONUS 4.1e-5 -> 7.5e-5, scaled down when the coming hours look wide),
and trades on a shorter cost horizon (HOLD 67 -> 55, STRESS_HOLD 0.28 -> 0.15
so stressed hours defer rebalancing). The execution layer's deadband grows
superlinearly with per-symbol cost, so expensive, thin pools are traded less
often. Drift estimation forgets old hours faster (FADING 0.0005 -> 0.001).

The residual-deviation term is evidence-gated continuation, not reversion:
the speed is regressed from the prefix and shrunk by 2.5 standard errors, so
absent continuation evidence means no overlay; the market component of the
forecast drift is amplified x2. Alpha is capped per symbol at a fixed share
of its own hourly volatility.

Local check (32 public samples + mirror + two time shifts, 128 paths):
Delta Sharpe +0.218 (SE 0.074), mean gross 0.692, turnover 0.00353/h,
double-cost Delta +0.332, peek -0.003. Per-set Delta +0.19..+0.24.
