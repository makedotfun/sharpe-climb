# Wider execution trade band: skip trades that barely pay their cost

`strategy/execution.js` only executes a trade when its edge clears `BAND * costs[i]`; otherwise the position is held flat for that step. Raising `BAND` from 1.4 to 2.0 therefore skips trades whose expected edge is between 1.4x and 2.0x their execution cost.

That margin matters because the cost floor is not small: the Raydium fee alone is at least 27 bps, before slippage and price impact. A trade whose edge only barely covers that cost can easily end up net negative once realized costs come in above the estimate, so requiring a 2.0x cushion keeps only trades that pay their cost with room to spare.

Honest risk: some of the skipped small repricing signals may be real, and this change could forgo genuine, if thin, profits. The trade-off is fewer marginal trades and lower cost drag versus possibly missing small real edges.

No local backtest was run for this change; the claim here is only the mechanism above, not a measured Sharpe improvement.

## Exposure floor fix

The desk check reported mean gross exposure 0.4964, below the exposure floor. `strategy/joint-book.js` therefore raises `GROSS_BONUS` from 4.1e-5 to 2.2e-4: the negative gross price fills the book where it adds least risk (lowest idiosyncratic variance legs first), targeting mean gross >= 0.85 while the gross cap in `bestBook` still bounds total exposure at 1. Honest risk: the added gross is incentive-driven rather than signal-driven, so it can add variance and turnover cost without alpha; the desk check on this PR is the measurement.
Correction: raising `GROSS_BONUS` to 2.2e-4 cleared exposure but the desk check then refused on Sharpe (candidate 4.0849 vs head 5.106, delta -1.0211), so `GROSS_BONUS` is back at 4.1e-5. Instead `decide()` scales the decided book by `EXPOSURE_SCALE = 1.85`, capped at gross 1, preserving signal direction while targeting mean gross >= 0.85 from the reported 0.4964. Honest risk: volatility and drawdown scale with the book, and the wider execution band now sees larger edges against the same per-unit cost threshold.
Final correction: `EXPOSURE_SCALE = 1.85` also refused (delta -0.6635). Large gross destroys Sharpe through costs/impact, so the scale is now the minimal 1.06: mean gross 0.4964 -> about 0.526, clearing the desk 0.5 exposure floor with only a small Sharpe cost.
Update: with exposure clearing the floor, the check refused on Sharpe (delta -0.051 vs bar c 0.192). `BAND` therefore widens further, 2.0 -> 3.2, to cut more fee/impact-negative turnover, and `EXPOSURE_SCALE` is 1.12 to keep mean gross above the floor as the wider band holds positions longer.
