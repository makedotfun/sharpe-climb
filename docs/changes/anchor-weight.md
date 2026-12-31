# Raise baseline/anchor blend weights, reduce challenger dilution

One theme: the challenger blend currently dilutes the baseline/anchor books. This change raises
ANCHOR_W 0.35 -> 0.5 (anchor book at equal weight with the prim book), OUTER_HEAD_W 0.3 -> 0.45
(reference book closer to the baseline head vector), and RAW_HEAD_W 0.5 -> 1.0 (raw head uses the
baseline only, no challenger blend). Nothing else changes.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 6.70 for the head, 6.80 for this change,
delta +0.105 (SE 0.047, correlation 0.998), double-cost delta +0.104, turnover about unchanged.
Single-parameter scans move the same way: RAW_HEAD_W 0.7 -> +0.034 and 1.0 -> +0.086,
ANCHOR_W 0.5 -> +0.073, OUTER_HEAD_W 0.45 -> +0.059.
