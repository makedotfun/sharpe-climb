# Aversion 46 core with a gross-floor margin

This revision returns to the strongest core found so far — base
`AVERSION` 46 — and adds only mild, robustness-checked adjustments
around it, keeping mean gross comfortably above the 0.5 floor:

- `strategy/joint-book.js`: `AVERSION` 38 -> 46 (more selective about
  variance per unit of expected return), `GROSS_BONUS` 4.1e-5 ->
  5.5e-5 (fills gross where it adds least risk, restoring mean gross
  to 0.553 on the public samples), `STRESS_AVERSION` 1.3 -> 1.15
  (the stressed-regime book is only mildly shrunk on top of the
  higher base aversion).
- `strategy/index.js`: `MOM_DAMP` 0.55 -> 0.65, so the weekly
  momentum sleeve changes more slowly between rebalances.

Selection was by robustness, not maximum public gain: aversion 44-48,
gross bonus 5e-5-5.75e-5, stress aversion 1.15 vs 1.3 and momentum
damping 0.55-0.65 were swept on the public samples with split-half /
odd-even / quarter / leave-one-out / bootstrap stability, and
finalists were checked on an independent synthetic generator built
from DESIGN.md's description across several priors (pattern strength
weak/base/strong/absent, higher volatility). Variants with higher
public delta but mean gross below 0.55 were rejected for floor
safety, as were gross bonuses of 5.75e-5 and above, which collapsed
the public delta. This combination was positive on the synthetic
priors except the no-pattern prior.

Public samples (in-sample): paired delta +0.057 (SE 0.047,
rho 0.9981), delta at 2x costs +0.006, gross 0.553, turnover
0.0030/h, wins 20/32 paths, worst split -0.015,
bootstrap P(delta > 0) = 0.90.
