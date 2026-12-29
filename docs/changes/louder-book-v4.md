# A louder book: the reverse calibration (v4)

Based on head `aafda5b`. This supersedes the v3 change in this pull request.
Seven constant changes, all opposite to the quieter-book direction:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0. The reference book is the
  primary drift sleeve alone.
- `strategy/joint-book.js`: `AVERSION` 38 -> 30 and `REFERENCE` 55 -> 35.
  The final mean-variance step shrinks the forecast-driven part less and
  leans less on the reference book.
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 -> 7, `CM_BASE` 0.08 -> 0.02,
  `BAND_BASE` 0.024 -> 0.06. The challenger takes smaller positions per
  unit of alpha, trades at a lower cost multiple, and rebalances inside a
  wider no-trade band.
- `strategy/execution.js`: `SYNC_GAMMA` 22.5 -> 12, keeping gross exposure
  up between joint decisions.

Evidence (tools/backtest.mjs, 32 public samples, paired against head):
candidate Sharpe 6.43 vs head 6.70, delta -0.267 (SE 0.160), mean gross
0.604, invested 99.2% of scored hours, turnover 1.16x. On
log-price-reflected samples delta is -0.188 at mean gross 0.609. The
public samples prefer the quieter calibration; this version deliberately
takes the other side of that trade while staying well above the gross
floor.
