# Let the anchor sleeve carry the baseline, trust the reference, trade less

The baseline book blends the anchor sleeve (35%) with the primary drift
sleeve (65%). On the public samples the anchor sleeve is the stronger of
the two: giving it the whole baseline weight, and letting the joint book
trust that reference more while trading less around it, raises the Sharpe
ratio with lower turnover and lower cost.

Changes, all in calibration of existing sleeves, no new signal:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 1.0 (the primary sleeve no
  longer dilutes the baseline book).
- `strategy/joint-book.js`: `REFERENCE` 55 -> 125, `AVERSION` 38 -> 54
  (stay closer to the reference book; size the joint book more
  conservatively per unit of variance).
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 -> 2.0, `BAND_BASE`
  0.024 -> 0.012 (the challenger may move further from the anchor, but
  its deadband tightens so small moves are not traded).
- `strategy/execution.js`: `BAND` 1.4 -> 2.8 (the execution layer
  re-prices only on larger forecast moves).

Public samples (tools/backtest.mjs, 32 paths): candidate Sharpe 7.04 vs
head 6.70, delta +0.345, mean gross 0.559 vs 0.547, turnover 0.95x,
cost per path 0.0061 vs 0.0064, delta at double costs +0.424, floors
pass, deterministic.

Robustness, same engine over transformed copies of the public samples
(mirrored prices, volatility scaled 0.7x and 1.4x, start hour shifted
+6h and +12h; 32 paths each): delta +0.368 / +0.257 / +0.104 / +0.096 /
+0.209 respectively, mean +0.207, all five positive. Neighbouring
calibrations (execution band 2.1 and 3.5, aversion 58) give public
deltas +0.341 to +0.347, so the gain sits on a plateau rather than a
spike. These transforms share the samples' paths, so they check
stability, not fresh-market generalisation; the desk's hidden paths
decide that.
