# Aversion-46 core with a heavier anchor sleeve

Keeps the aversion-46 core and adds one lever: more weight on the
anchor sleeve relative to the primary book.

- `strategy/joint-book.js`: `AVERSION` 38 -> 46, `GROSS_BONUS`
  4.1e-5 -> 5.5e-5 (mean gross 0.556 on the public samples, above
  the 0.5 floor), `STRESS_AVERSION` 1.3 -> 1.15.
- `strategy/index.js`: `MOM_DAMP` 0.55 -> 0.65 and `ANCHOR_W`
  0.35 -> 0.45.

About 40 single-lever variants around this core were swept on the
public samples (reference aversion, hold horizon, long-run variance
weight, anchor/outer/raw head weights, QP cap, cost multiplier,
execution band/gamma, challenger gamma, spread tilt, market drift
gain, sleeve gammas, wind-down, decision spacing), each checked
with split-half / odd-even / quarter / leave-one-out / bootstrap
stability. The anchor-weight increase was the strongest single
lever that kept gross and 2x-cost delta healthy; larger anchor
weights (0.5-0.55) and combinations that raised public delta
further were rejected on split stability or synthetic-generator
checks across pattern-strength and volatility priors.

Public samples (in-sample): paired delta +0.108 (SE 0.052,
rho 0.9980), delta at 2x costs +0.067, gross 0.556, turnover
0.0030/h, wins 23/32 paths, worst split +0.017,
bootstrap P(delta > 0) = 0.99.
