# Higher joint-book aversion, slower momentum sleeve, calmer stress book

Three small constant changes, all in the conservative direction:

- `strategy/joint-book.js`: `AVERSION` 38 -> 50 and `GROSS_BONUS`
  4.1e-5 -> 5e-5, so the joint book is more selective about variance per
  unit of expected return while mean gross stays above the floor
  (0.526 vs head 0.547 on the public samples). `STRESS_AVERSION`
  1.3 -> 1.0, so the stressed-regime book is not additionally shrunk
  on top of the higher base aversion.
- `strategy/index.js`: `MOM_DAMP` 0.55 -> 0.8, so the weekly momentum
  sleeve that feeds the primary book changes more slowly between
  rebalances (more weight on the previous sleeve, less on each new
  weekly reading).

Selection was by plateau and cross-checks, not maximum public gain:
neighbouring aversion values (46-54), momentum damping (0.65-1.0) and
stress aversion were swept on the public samples with split-half /
quarter / bootstrap stability, and the combination was checked on an
independent synthetic generator built from DESIGN.md's description
across several priors (pattern strength weak/base/strong/absent,
higher volatility), where it stayed non-negative in most settings.
Signal-amplifying changes that scored higher on the public samples
but negative on the synthetic priors were rejected.

Public samples (in-sample): paired delta +0.107 (SE 0.057, rho 0.9981),
delta at 2x costs +0.107, gross 0.526, turnover 0.0028/h, floors pass.
