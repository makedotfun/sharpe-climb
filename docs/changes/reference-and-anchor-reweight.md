# Reference and anchor reweight

This change leans the book harder into its reference/anchor structure and
trades less around it:

- `strategy/joint-book.js`: `REFERENCE` 55 -> 110 and `LONG_RUN` 0.75 -> 0.9,
  doubling the reference-book weight and keeping more of the long-run tilt.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.65, `ANCHOR_GAMMA` 12.2 -> 16,
  `PRIM_GAMMA` 11.6 -> 16, `OUTER_HEAD_W` 0.3 -> 0.45 and
  `RAW_HEAD_W` 0.5 -> 0.85, so the anchor and both heads carry more of the
  target and the QP penalises deviations from it more strongly.
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 -> 2, letting the challenger
  book move further from its prior before the penalty binds.
- `strategy/execution.js`: `BAND` 1.4 -> 2.5, widening the no-trade band so
  repricing only trades on larger deviations, cutting turnover and fees.

No strategy logic changes; only these nine constants. The intent is a
steadier, more anchor-driven book whose Sharpe is less diluted by
small, cost-bearing rebalances.
