# Cost-regime-aware execution: defer discretionary trades out of thin-pool hours

## Summary

The per-unit trade cost κ (venue fee + 2 bps slippage + the $10,000 constant-product
impact term) varies a lot hour to hour because pool depth does: on the public samples
the median κ runs 38–96 bps per asset, the 99th percentile reaches 1.3–2.6× the
median, and κ is highly persistent (lag-1 autocorrelation ≈ 0.99 for SOL). The head's
execution layer prices each trade at the current κ only, so a discretionary rebalance
pays the same fee rate in a thin hour as in a deep one.

This change makes the execution layer cost-regime aware:

1. **Regime-scaled QP trade fee** (`strategy/execution.js`): each asset's cost is
   tracked with an EWMA (weight 0.06/h). The QP's per-asset trade fee is multiplied by
   `clip((κ / κ_ewma)^1.5, 1, 5)`, so trades are priced higher exactly when the
   current hour is expensive relative to the asset's recent cost regime, and never
   cheaper than the head prices them. The QP then naturally defers or shrinks
   discretionary trades in thin hours and routes around expensive assets.
2. **Regime-scaled no-trade band**: the hourly deadband widens by
   `clip(κ / κ_ewma, 1, 4)` and the base band moves 1.4 → 1.8, so small deltas are
   held rather than traded at spike costs.
3. **Remaining-time fee amortization**: the fee horizon factor becomes
   `clip((28 − dayFloat) / 8, 0.25, 1)` in place of `clip((22 − dayFloat) / 5, 0.3, 1)`,
   so a trade's fee amortizes over the scored time actually remaining in a 28-day path
   (168 h warm-up + 504 scored hours) instead of being over-penalized from day 20.5 on.
4. **Factor penalty 2.0 → 1.5** (`strategy/risk.js`): with execution now deferring
   trades in expensive hours, a slightly lower market-factor penalty in the execution
   covariance keeps gross exposure near the head's instead of drifting down.

## Local verification (public samples, `tools/backtest.mjs`)

- Paired Δ̂ = +0.126 annualized Sharpe vs the head over the 32 public paths
  (SE 0.036); both split halves positive (16 paths each: +0.116 / +0.139).
- Floors pass: mean gross 0.544 (head 0.547), invested share 0.994.
- Turnover 0.980× the head; Δ̂ at 2× costs +0.149 (still positive).
- Candidate Sharpe 6.83 vs head 6.70 on the samples.

Disclosure: this entry was built with AI assistance (Muse) for the make.fun desk round.
