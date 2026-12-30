# Reference-led joint book with a wider execution band

One change, three files, all constants:

- `strategy/index.js`: `OUTER_HEAD_W` 0.3 -> 0.6. The daily reference book
  blends toward the baseline sleeve (anchor + drift QPs) and away from the
  challenger sleeve.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 110 and `AVERSION` 38 -> 56,
  with `GROSS_BONUS` 4.1e-5 -> 6.0e-5. The joint book holds closer to that
  reference and sizes more cautiously per unit of variance, while the
  larger gross bonus keeps the book filled where it adds least risk, so
  mean gross stays clear of the floor.
- `strategy/execution.js`: `BAND` 1.4 -> 3.0. The hourly repricing skips
  trades whose delta is under three times the symbol's round-trip cost,
  instead of 1.4 times, so micro-adjustments no longer pay fees and impact.

The idea is one posture applied at each layer: trust the slower daily
reference more, move the joint book less eagerly, and let small hourly
deltas ride instead of trading them. Nothing about the signals changes.

Public samples (32 paths, `tools/backtest.mjs`, in-sample): candidate
Sharpe 6.84 vs head 6.70, mean gross 0.541 vs 0.547, turnover 0.94x the
head's, delta at 2x costs +0.164, peek ic_hour 0.008.
