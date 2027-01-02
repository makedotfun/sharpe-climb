# Wick variance pricing inside the refine step, on a wider parameter platform

The refine step prices each symbol from predicted variance and drift, then
paces turnover against a budget. This change adds one signal to that pricing
and moves the refine constants onto a wider, flatter region of their
parameter space.

- **Wick variance signal (`wick-var.js`).** For each symbol the signal tracks
  the ratio of wick length to bar range, plus a depth-withdrawal variance
  term, and turns them into a multiplicative variance adjustment and a small
  drift tilt scaled by predicted volatility. Both enter only through the
  refine pricing, so the pace budget still schedules every trade the signal
  implies; nothing trades outside the optimizer.
- **Refine constants.** PACE 0.0955 to 0.18, RISK 148 to 180, PULL 122 to
  50. An 18-point grid over these constants shows a broad plateau rather
  than a spike; the chosen point sits inside the plateau with move headroom
  rather than at the grid maximum.

Evidence on the 32 public samples: Sharpe delta +0.716 (SE 0.159) at move
0.0844 of the 0.10 budget, +0.381 at twice the trading costs. First half
+0.944, second half +0.429, so the gain is not carried by one half.
Ablation: constants alone +0.400, adding the variance signal +0.710, adding
the market-direction drift term +0.716. The signal contributes about +0.31
with the same sign in both halves.
