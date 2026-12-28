# Raise anchor weight and widen the execution no-trade band

Two small, related changes:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.8. The anchor sleeve (slow
  drift, depth-aware) carries more of the baseline book and the primary
  sleeve less; nothing else in the blend changes.
- `strategy/execution.js`: `BAND` 1.4 -> 2.8. The execution layer skips
  a leg whose target move is under 2.8x its per-unit cost instead of
  1.4x, so small repricings that cannot pay their fee, slippage and
  impact are not traded.

Public-sample backtest (tools/backtest.mjs, 32 paths, against head
aafda5b): candidate Sharpe 6.878 vs head 6.700, delta +0.178,
SE 0.086, return correlation 0.9962, mean gross 0.555 (floor 0.5),
turnover ratio 1.00, double-cost delta +0.189. Deterministic.
