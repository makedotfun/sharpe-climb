# Sleeve rebalance, shrunk: moderate anchor tilt, cheaper execution, joint-book trust

A shrunk version of the sleeve rebalance. The aggressive constants move
only halfway from the head toward the earlier candidate, the pair prior
is left at the head's, and execution stops paying for trades too small
to earn their cost:

- `index.js`: `ANCHOR_W` 0.35 -> 1.175 (the reference leans on the
  anchor sleeve without shorting the primary drift book outright),
  `ANCHOR_GAMMA` 12.2 -> 14, `OUTER_HEAD_W` 0.3 -> 0.325,
  `RAW_HEAD_W` 0.5 -> 0.6.
- `challenger.js`: `CHAL_GAMMA` 3.5 -> 2.5, `B_RES_W` 0.85 -> 0.925,
  `MKT_DRIFT_GAIN` 0.75 -> 0.625.
- `execution.js`: `JS_MULT` 1.35 -> 0.8, `STEP_DAY` 0.88 -> 0.915,
  `BAND` 1.4 -> 2.8 (a repricing step smaller than 2.8x its cost is not
  traded), and the duplicate pair tilt is removed; the joint book
  already prices the spread.
- `joint-book.js`: `REFERENCE` 55 -> 70, `HOLD` 67 -> 45,
  `WIND_DOWN` 100 -> 200, `LONG_RUN` 0.75 -> 0.8,
  `LASTING_LIFT` 0.75 -> 0, `AVERSION` 38 -> 41,
  `GROSS_BONUS` 4.1e-5 -> 6.5e-5 so mean gross stays clear
  of the floor.
- `drift-phases.js`: `FADING` 0.0005 -> 0.0015, `STRONG` 1.35 -> 1.6,
  `LASTING` 0.75 -> 0.4: recent drift evidence counts more, the
  present phase is extrapolated less.
- `drift.js`: `ROBUST_NU` 1.35 -> 1.8.

In-sample on the 32 public samples: head Sharpe 6.70, candidate 7.26,
delta +0.56 (SE 0.132), both halves positive, double-cost delta +0.71,
turnover 0.86x head, mean gross 0.541, peek 0.008. This is in-sample
evidence only; the desk's fresh paths decide.
