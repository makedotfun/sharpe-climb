# Aversion-46 core with a wider QP cap and primary momentum

Keeps the aversion-46 / anchor-weight core and adds two levers in
the outer book: a wider cap on the QP sleeve and more momentum
weight on the primary sleeve.

- `strategy/joint-book.js`: `AVERSION` 38 -> 46, `GROSS_BONUS`
  4.1e-5 -> 5.5e-5 (mean gross 0.556 on the public samples, above
  the 0.5 floor), `STRESS_AVERSION` 1.3 -> 1.15.
- `strategy/index.js`: `MOM_DAMP` 0.55 -> 0.65, `ANCHOR_W`
  0.35 -> 0.45, `QP_CAP` 1.0 -> 1.4, `PRIM_MOM` 0.06 -> 0.12.

About 65 single-lever variants around the previous core were
swept on the public samples (reference aversion, hold horizon,
long-run variance weight, stress hold, decision spacing,
wind-down, QP cap, cost multiplier, outer/raw head weights,
anchor/primary momentum and gammas, execution band/gamma/head
anchor, challenger gamma/spread tilt/market drift gain/anchor
lambda/off-diagonal scale, drift spread tilt/beta mix, risk
covariance/diagonal shrinkage, anchor nu/clip), each checked
with split-half / odd-even / quarter / leave-one-out / bootstrap
stability, then combinations of the strongest in-file levers.
Raising the QP cap and primary momentum together was the
strongest combination that kept gross and the 2x-cost delta
healthy within two strategy files; larger caps (1.5) collapsed
on split stability.

Public samples (in-sample): paired delta +0.154 (SE 0.059,
rho 0.9973), delta at 2x costs +0.117, gross 0.556, turnover
0.0030/h, wins 22/32 paths, worst split +0.017,
leave-one-out minimum +0.131, bootstrap P(delta > 0) = 1.00.
