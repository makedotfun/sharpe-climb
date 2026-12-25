# Anchor-only head, stronger risk aversion, faster momentum rebalance

## Change (strategy/index.js only)

- `ANCHOR_W` 0.35 -> 1 and `OUTER_HEAD_W` 0.3 -> 1, `RAW_HEAD_W` 0.5 -> 0.9: the reference book is the anchor head alone; the primary and challenger sleeves no longer dilute it.
- Drop the joint-book override at the end of `onHour`; the executed book is returned directly.
- `ANCHOR_GAMMA` 12.2 -> 16 (stronger risk aversion in the anchor QP).
- `MOM_REB_MS` 168h -> 72h (momentum sleeve rebalances every 3 days).
- `COST_MULT` 0.11 -> 0.10.

## Why

Ablations on the public samples showed the execution layer is essential, while the joint override, challenger sleeve and primary sleeve each reduced Sharpe. Neighbouring values (gamma 13/20, rebalance 60h/84h, anchor weight 0.9) were all worse than the chosen point, so this is a local optimum rather than a knife-edge fit.

## Public backtest (tools/backtest.mjs vs head aafda5b)

- paths=16: Sharpe 8.1097 vs head 7.5907, delta +0.5190 (margin 0.3795), t=0.421, turnover ratio 0.985, 2x-cost delta +0.5024, cost gate pass.
- paths=8: Sharpe 9.7218 vs head 9.4140, delta +0.3078, turnover ratio 0.980, 2x-cost delta +0.3034, cost gate pass.
