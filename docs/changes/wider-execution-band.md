# Wider execution trade band: skip trades that barely pay their cost

`strategy/execution.js` only executes a trade when its edge clears `BAND * costs[i]`; otherwise the position is held flat for that step. Raising `BAND` from 1.4 to 2.0 therefore skips trades whose expected edge is between 1.4x and 2.0x their execution cost.

That margin matters because the cost floor is not small: the Raydium fee alone is at least 27 bps, before slippage and price impact. A trade whose edge only barely covers that cost can easily end up net negative once realized costs come in above the estimate, so requiring a 2.0x cushion keeps only trades that pay their cost with room to spare.

Honest risk: some of the skipped small repricing signals may be real, and this change could forgo genuine, if thin, profits. The trade-off is fewer marginal trades and lower cost drag versus possibly missing small real edges.

No local backtest was run for this change; the claim here is only the mechanism above, not a measured Sharpe improvement.
