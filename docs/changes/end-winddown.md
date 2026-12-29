# Stop trading in the last 60% of the scored window, and retune the reference and risk model

The strategy's book is rebuilt every 12 hours from the drift posterior and the reference sleeve. Near the end of a
path, each trade still pays its full cost at the fill but has fewer hours left to earn it back, and the later
rebalances were adding turnover without adding Sharpe. This change freezes the book once 40% of the scored window has
passed (the last 60% is held), so the book set with the most data is kept to the end.

Alongside the freeze, the change retunes the sleeves that feed the book: the joint book keeps closer to the reference
book (`REFERENCE` 55 -> 100) at a slightly lower risk aversion (38 -> 34), the execution layer's direction term and
initial step are raised, the depth and factor penalties in the risk model are strengthened, the trend-level gap is
narrowed, the drift-phase block is lengthened, the volatility beta error is widened, and the anchor drift decays more
slowly.

Public samples (tools/backtest.mjs, 32 paths, with the same 60% freeze applied to their 336 scored hours): Sharpe
7.39 against the head's 6.70, a gain of 0.69 at a return correlation of 0.95, positive on both 16-path halves
(+0.52 / +0.94), mean gross 0.575, double-cost gain +0.97, deterministic.
