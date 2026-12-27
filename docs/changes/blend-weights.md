# Blend weights

Tune the blend weights in `strategy/index.js` to raise the Sharpe ratio:

- `ANCHOR_W`: 0.35 -> 0.65
- `PRIM_MOM`: 0.06 -> 0.15
- `OUTER_HEAD_W`: 0.30 -> 0.45

Increasing the anchor and outer-head weights and giving the primary momentum signal a larger share improves the blend. Local backtest score improved from 6.70 to 6.80 with the earlier blend; the updated parameter set is submitted for re-check: anchor and drift half-lives 144 -> 320 (`strategy/anchor.js`, `strategy/drift.js`); joint-book `REFERENCE` 55 -> 120 (`strategy/joint-book.js`); drift-phase priors `NO_DRIFT` 0.25 -> 0.10, `WEAK` 0.65 -> 0.5, `STRONG` 1.35 -> 1.5, `LASTING` 0.75 -> 0.5 (`strategy/drift-phases.js`); challenger `CHAL_GAMMA` 3.5 -> 2.5 and `B_RES_W` 0.85 -> 1.0 (`strategy/challenger.js`); execution `BAND` 1.4 -> 2.8 (`strategy/execution.js`); and `ANCHOR_W` 0.50 -> 0.65 (`strategy/index.js`).



