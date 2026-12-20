# Raise the QP cost multiplier from 0.11 to 0.14

One knob in `strategy/index.js`: `COST_MULT` 0.11 → 0.14, so the daily
exact L1-QP step prices its own trading costs (venue fee, slippage and
reference-trade impact) a little more heavily before it moves the book.

Rationale: the head already trades very little (turnover ≈ 0.0030/hour on
the public samples), and the remaining cost drag is a certain loss while
the alpha it chases is uncertain. Pricing costs higher in the optimizer
should skip the marginal rebalances whose expected drift gain does not
cover their fees, which also helps under the doubled-cost stress test.

Public-sample backtest (32 paths, in-sample, proves nothing): candidate
Sharpe 6.737 vs head 6.700 (Δ +0.037, SE 0.044, ρ 0.998), turnover
0.002912 vs 0.002970/hour, mean gross 0.542, Δ at doubled costs +0.029,
deterministic. The desk's fresh paths decide.
