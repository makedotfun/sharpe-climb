# Widen the execution no-trade band

The execution layer skips rebalances smaller than BAND times the venue cost. On the 32 public sample paths I widened it from 1.4 to 1.8; everything else stays the same. The band cuts small cost-heavy trades while keeping the same books on larger moves.

Public samples (`node tools/backtest.mjs --head strategy` baseline, candidate with this change): Sharpe 6.70 -> 6.77, paired gain +0.065, standard error 0.028, correlation 0.9997 with the head, mean gross 0.546, turnover 0.0030/h, positive at double costs.
