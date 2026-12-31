# Widen the execution no-trade band

Change: `strategy/execution.js` BAND 1.4 -> 1.6.

Rationale: a moderately wider no-trade band skips marginal rebalances whose expected edge is below the fee and slippage they incur, cutting churn and fee drag while still tracking the target book. This should improve risk-adjusted return (Sharpe) without changing the signal or risk model.
