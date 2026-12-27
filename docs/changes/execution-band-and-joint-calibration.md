# Execution band and joint calibration

Calibrate execution, the joint book and the estimators without changing the signals. All changes are fixed-constant recalibrations only; no signal logic is altered.

## Changes

- Execution (`strategy/execution.js`): `BAND` 1.4 -> 2.8 and `JS_MULT` 1.35 -> 1.15.
- Joint book (`strategy/joint-book.js`): `REFERENCE` 55 -> 75, `AVERSION` 38 -> 44, `FILL_NOISE` 11/72 -> 0.25, `GROSS_BONUS` 4.1e-5 -> 5.5e-5 and `WIND_DOWN` 100 -> 375.
- Anchor and challenger (`strategy/index.js`, `strategy/challenger.js`): `ANCHOR_W` 0.35 -> 0.45 and `CHAL_GAMMA` 3.5 -> 2.8.
- Drift phases (`strategy/drift-phases.js`): `FADING` 0.0005 -> 0.001, `WEAK` 0.65 -> 0.5, `STRONG` 1.35 -> 1.65 and `NU` 8 -> 12.
- Risk (`strategy/risk.js`): `SYM_DEPTH_BETA` 2.5 -> 4 and `FACTOR_PEN` 2 -> 4.
- Volatility (`strategy/volatility.js`): `BURN` 12 -> 0 and `OWN_SPREAD` 0.45 -> 0.3.

## Public-sample results

- Sharpe 7.21 versus 6.70 for the current head, delta 0.514 (SE 0.092).
- Gross 0.549, invested 99.4%.
- Delta at double costs: 0.571.
- Peek `ic_hour` 0.010.
- Positive in both sample halves, and in the reversed and late samples.
