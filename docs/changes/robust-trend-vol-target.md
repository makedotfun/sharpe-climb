# Robust trend book with volatility targeting

A deliberately simple, low-parameter alternative book, prepared as a
candidate change for the sharpe-climb desk round (deadline
2026-12-31 20:00 CST). Not yet submitted.

## What it does

- **Signal:** cross-sectional momentum on demeaned log returns over
  168h (weight 1) and 336h (weight 2), matching the horizons the
  campaign's own momentum changes found useful.
- **Trend filter:** a symbol is only traded when the slow (336h) trend
  agrees in sign with the blended trend, cutting counter-trend churn.
- **Volatility scaling:** scores are divided by each symbol's EWMA
  hourly volatility (72h half-life) and shrunk with `tanh`, so a single
  wild pool cannot dominate the book.
- **Volatility targeting:** gross exposure scales toward a 0.6% hourly
  portfolio-vol target using a diagonal variance estimate only —
  no fitted correlations, to avoid overfitting the public samples.
  Gross is clamped to [0.55, 0.95], keeping the book invested
  (the check requires mean gross >= 0.5).
- **Caps and turnover control:** per-name |weight| <= 0.25, decisions
  once per day, 50% smoothing toward the new book, and a 0.01 trade
  band, all aimed at paying less venue fee + slippage + impact.

## Honest caveats

- The current head is already a sophisticated multi-sleeve strategy;
  a wholesale replacement must clear a much higher bar than a small
  change that tracks the head. This file is best used either as a
  reference book or blended into the head at a modest weight, after
  checking on the public samples with `tools/backtest.mjs`.
- No parameters were fitted to the sample paths; horizons and caps are
  round, conventional values chosen a priori.
