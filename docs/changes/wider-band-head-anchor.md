# Wider trade band, stronger head anchor

Small robustness change to the execution layer:

- `BAND` 1.4 -> 3.0: skip hourly repricing trades whose size is below
  3x the per-unit cost, cutting churn that cannot pay for itself.
- `HEAD_ANCHOR` 0.2 -> 0.3 and `OUTER_HEAD_W` 0.3 -> 0.5: lean more on
  the daily reference book, less on the hourly challenger repricing.

Public-sample backtest (tools/backtest.mjs, 32 paths, head aafda5b):
candidate Sharpe 6.82 vs head 6.70, delta +0.12, mean gross 0.544,
deterministic. In-sample only; the check margin at this head Sharpe
is about 0.34, so this may not clear the bar on fresh paths.
