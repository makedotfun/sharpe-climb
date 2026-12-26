# Skip trades that barely pay for themselves: widen the execution band

The execution layer already refuses a trade whose size is below `BAND` times its per-unit cost, but at 1.4 the
threshold still lets through many small adjustments whose expected gain is of the same order as the fee, slippage
and impact they pay. This change doubles the band to 2.8 and changes nothing else: the book only moves when the
target has drifted at least 2.8 cost-units away from the inventory, so the trades that remain are the ones with a
clearer edge, and turnover and cost per path both fall.

Public samples (tools/backtest.mjs, 32 paths, in-sample): Sharpe 6.79 against the head's 6.70, a gain of 0.091
(standard error 0.033) at a return correlation of 0.999 with the head, positive on both 16-path halves
(+0.079 and +0.105), +0.107 at double costs, turnover 0.98x of the head and mean gross 0.543. Neighbouring
widths point the same way (1.8 and 3.5 also gain on both halves), while 4.5 and beyond give the gain back as the
book goes stale, which is why the middle of the plateau was chosen rather than the sample maximum.
