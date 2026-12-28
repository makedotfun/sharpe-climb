# Sleeve rebalance toward the anchor book

One change: the weights that combine the existing sleeves in
`strategy/index.js`. No new module, no new signal.

- `ANCHOR_W` 0.35 -> 3: the combined head book extrapolates the anchor
  (fair-value reversion) book against the primary drift book instead of
  blending them 35/65. The anchor sleeve is the stronger of the two on
  the public samples, and the primary book mostly dilutes it.
- `PRIM_MOM` 0.06 -> 0.12: the primary book keeps more of its damped
  weekly momentum, which is the part of it that still adds.
- `QP_CAP` 1.0 -> 1.4: both QP sleeves may hold a larger book before
  the gross cap binds; the final book is still normalised to gross <= 1.
- `RAW_HEAD_W` 0.5 -> 0.35: the raw reference leans more on the
  challenger book and less on the head vector.

Local backtest on the 32 public sample paths against head
`aafda5b4c6c7b2895965ceee9ff869ad481bce4e`
(`node tools/backtest.mjs --head <head>/strategy --json`):

- candidate Sharpe 7.08 vs head 6.70, delta +0.38, SE 0.19, rho 0.97
- double-cost delta +0.34, turnover ratio 1.06
- floors pass (mean gross above 0.5, invested above 50%)

The public samples are in-sample for this tuning, so the check's fresh
paths are the real test; the direction (anchor over primary) was
monotone across a wide range of weights rather than a single spike.
