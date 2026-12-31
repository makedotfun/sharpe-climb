# Put trading cost in the objective and anchor to the head book, trade less

One idea: the head trades too often for the drift it earns. This change makes every layer price its own turnover and stay closer to the daily reference book, so the strategy only trades where expected drift pays for the trade.

- Challenger QP: cost multiplier 0.08 -> 0.20 and no-trade band 0.024 -> 0.04, so the challenger book internalises venue fee, slippage and impact before it moves.
- Execution: no-trade band 1.4 -> 2.2 (in units of per-symbol cost), head anchor 0.20 -> 0.30, reference weight calm 0.57 -> 0.65 and stress 0.38 -> 0.46, JITOSOL/SOL variance multiplier 1.35 -> 1.0.
- Baseline blend: anchor sleeve weight 0.35 -> 0.45.

Public samples (tools/backtest.mjs, 32 paths, in-sample): Sharpe 7.00 vs head 6.70, delta +0.30, SE 0.09, rho 0.994, turnover 0.94x head, double-cost delta +0.33. Both 16-path halves positive (+0.19/+0.43), odd/even halves positive (+0.14/+0.44). In-sample only; the check's 256 fresh paths decide.
