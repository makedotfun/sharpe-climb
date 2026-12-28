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

The portfolio uses long-run market and own variance to adjust the forecast
risk penalty by at most 40% in either direction. It retains the upstream
reference penalty, stress multipliers and horizon shape. A 10% shorter base
amortization horizon limits turnover. A modest increase in the gross incentive
helps offset lower conviction after shocks. These changes replace the earlier
elapsed-time ramp, which underperformed on the desk.

The main risk is discounting genuine drift that happens to precede volatility.
The weight bounds, variance normalizations and risk settings are heuristics.
The public paths informed development and are shorter than the official paths.
Run the public comparison with
`node tools/backtest.mjs --head ../head/strategy` against a checkout of upstream
main. The paired test on the public paths does not establish a significant gain.
