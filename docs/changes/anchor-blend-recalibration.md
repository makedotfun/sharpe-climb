# Anchor-blend recalibration

Trust the anchor book more, trade a little less.

## Changes

- strategy/challenger.js: CHAL_GAMMA 3.5 to 2.5, BAND_BASE 0.024 to 0.012.
- strategy/execution.js: BAND 1.4 to 1.85, STEP_DAY 0.88 to 0.92, HEAD_ANCHOR 0.2 to 0.3.
- strategy/index.js: ANCHOR_W 0.35 to 0.8, OUTER_HEAD_W 0.3 to 0.45, RAW_HEAD_W 0.5 to 0.7.
- strategy/joint-book.js: REFERENCE 55 to 70, LONG_RUN 0.75 to 0.9.

## Backtest (public samples)

- 32 paths, in-sample.
- Candidate Sharpe 6.91 vs head 6.70 (delta +0.21).
- Gross 0.58, turnover 1.01x.
- Delta at double costs +0.27; deterministic.
- Halves +0.30 / +0.14.
