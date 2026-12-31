# Faster drift fading and stricter cost discipline

One theme: trust recent evidence more and trade less for it.

- `drift-phases.js`: `FADING 0.0005 -> 0.002` — old hours decay faster in the
  drift-phase estimate, so the forecast follows the current drift regime
  instead of averaging over stale phases.
- `execution.js`: `BAND 1.4 -> 2.8` — wider no-trade band around the held
  book; small repricings no longer pay venue fees.
- `challenger.js`: `CM_BASE 0.08 -> 0.16` — the challenger QP prices its
  own turnover higher.
- `joint-book.js`: `REFERENCE 55 -> 80`, `AVERSION 38 -> 32` — the final
  joint book leans more on the (now cheaper-to-hold) reference book while
  keeping mean gross exposure above the floor.

Public samples (32 paths, in-sample): Sharpe 6.95 vs head 6.70,
delta +0.250 (SE 0.087, rho 0.9945), delta at 2x costs +0.331,
turnover 0.92x head, mean gross 0.539, invested 99.4%.
