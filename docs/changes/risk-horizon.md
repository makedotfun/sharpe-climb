# Temper drift estimates after volatility shocks

A large return can come from persistent drift or a temporary jump in volatility.
At a decision time, the strategy can use bars already closed since that return
to distinguish the two. The latest return has no such evidence and keeps its
original weight.

The drift fit walks the observed prefix backwards once. For each asset, it
combines the bar range relative to total variance with the squared residual
relative to own variance. The residual accounts for uncertainty in the common
factor. A capped, exponentially decayed excess over the reference level sets
the weight on each older score. The weight stays in [0.65, 1.35]. Carried bars
decay the evidence without adding a measurement. This changes the drift score
only, leaving the information matrix and the observed returns intact.

## Exposure and execution

The previous submission fell below the mean gross floor (0.4988). This
revision restores the upstream risk penalty and normal amortization horizon,
with a higher gross incentive than upstream. The optimizer decides where to
put extra exposure and still accounts for the cost of changing positions.

During stress, the horizon multiplier falls from 0.28 to 0.18. This raises
the threshold for a trade while pools are thin. Large changes can still
clear the threshold. On the public samples I compared each rebalance with
holding the previous book until the next rebalance, including the cost to
rejoin. The previous revision lost roughly 2 basis points on average at
liquidity drops. Only 15 such trades occurred, so that observation motivated
a test rather than a rule to skip all trades on entry to stress.

The main risks are discounting real trends ahead of volatility, carrying
extra exposure with weak signals and reacting slowly to a change in regime.
The public paths informed development and are shorter than the official
paths. Use `node tools/backtest.mjs --head ../head/strategy` against upstream
main. The public paired test does not establish a significant gain.
