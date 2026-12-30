# Rebalance toward anchor and reference books

This change rebalances the strategy toward the anchor and reference books:

- `strategy/index.js`: `ANCHOR_W` 0.35 → 0.5, `OUTER_HEAD_W` 0.3 → 0.5, and `RAW_HEAD_W` 0.5 → 0.7.
- `strategy/joint-book.js`: `REFERENCE` 55 → 70.
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 → 2.5.

In-sample results: sample Sharpe 6.84 vs 6.70, delta +0.144, SE 0.068, gross 0.566. Under double costs, the delta is +0.174. These figures are in-sample.
