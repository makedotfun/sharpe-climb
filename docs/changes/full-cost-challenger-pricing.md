# Charge the challenger its full trading cost, at a fixed price

One file, two constants in `strategy/challenger.js`:

- `CM_BASE` 0.08 -> 0.16: the L1 cost multiplier inside the challenger
  sleeve's daily QP doubles.
- `CM_ADAP` 0.15 -> 0: the multiplier no longer shrinks when the sleeve's
  recent shadow PnL looks good.

## Why

The challenger re-solves daily against alpha estimates whose useful life is
days, not weeks: drifts are regime-dependent, phases turn, and the estimates
themselves are noisy. Pricing a trade at 0.08 of its unit cost in the
objective amortises that cost over roughly twelve days of alpha. Doubling
the price assumes roughly six, which is the conservative reading of how long
a daily drift estimate stays true, and it makes the QP refuse marginal
trades whose expected drift barely covers the fee, slippage and impact they
actually pay.

The adaptive term made the price procyclical: after a good shadow stretch
the sleeve was charged less for trading, exactly when its recent success is
most likely to be partly luck. A fixed price removes that feedback loop.
Nothing else changes: same alpha, same covariance, same solver, same
deadband. Turnover falls a little; the book tracks the head closely
(rho about 0.997 on the public samples), so the paired test keeps a small
standard error.

## Evidence (local, honest)

- Public samples (32 paths, `tools/backtest.mjs`): Sharpe 6.70 -> 6.82,
  delta +0.117, SE 0.060, margin 0.335, rho 0.9972, delta at double costs
  +0.116, turnover 0.97x, mean gross 0.537, invested 99.4%, peek 0.008,
  deterministic. Both 16-path halves positive (+0.05 / +0.19); the mirrored
  samples give +0.15.
- On a home-made wide-prior generator (regime volatility, fat tails, jumps,
  mean reversion, slow drifts and a JITOSOL-SOL spread, strengths drawn per
  path including zero; ten batches of 32 paths at varied pattern strength,
  depth and volatility) the delta averages about +0.02 to +0.04 with both
  signs across batches. That is a small, cost-side gain, not a large one,
  and it is reported as such.
