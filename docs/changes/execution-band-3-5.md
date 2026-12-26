# Widen the execution no-trade band (BAND 1.4 -> 3.5)

One constant in `strategy/execution.js`: skip rebalances whose weight change is
under 3.5x the per-unit cost instead of 1.4x, so the book stops paying fees and
slippage for adjustments too small to matter.

Local paired checks against the current head (32 public samples, mirrored and
time-shifted samples, and an approximate generator built from DESIGN.md) were
positive in every set, including at double costs, with turnover slightly lower.
The expected gain is small; this is submitted as a low-cost, mechanism-first
change, not as a claim of a large Sharpe improvement.
