# Slower momentum book, wider QP cap

Attempt 8 (shrinkage toward the head) was refused with hidden
delta -0.0143. This attempt keeps that shrinkage and the joint-book
constants, and changes only how fast the momentum book turns over
and how much room the QP sleeve has:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.30 (as attempt 8),
  `MOM_DAMP` 0.55 -> 0.75 (momentum book changes more slowly,
  lower turnover), `QP_CAP` 1.0 -> 1.2 (modestly wider QP sleeve;
  the 1.4 cap of attempt 7 was not kept).
- `strategy/joint-book.js`: `AVERSION` 38 -> 46,
  `STRESS_AVERSION` 1.3 -> 1.15, `GROSS_BONUS` 4.1e-5 -> 5.5e-5
  (as attempt 8; mean gross 0.554 on the public samples).

Anchor-heavy variants (ANCHOR_W 0.65-1.0) scored well on the
public samples but negative on independently generated synthetic
markets, so they were rejected; this setting was chosen for
positive synthetic means on two seeds.

Validation:
- Public samples (in-sample): paired delta +0.078, delta at 2x
  costs +0.027, gross 0.554, turnover 0.0030/h, rho 0.9977.
- Synthetic markets (48 paths x 5 scenarios): seed 42 mean
  paired delta +0.029, seed 777 mean +0.067.
