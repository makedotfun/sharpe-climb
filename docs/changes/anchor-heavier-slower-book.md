# Anchor-heavier, slower book: trust the residual-drift sleeve, trade less on noise

The head blends two daily baseline sleeves (anchor 35% / primary 65%), then a
challenger, an hourly execution repricing and a joint-book step. Ablations on
the 32 public sample paths show the anchor sleeve (robust beta-residual drift,
144h half-life, depth-aware weighting) is the stronger of the two baseline
sleeves: anchor-only scores Sharpe 6.87 against the head's 6.70, primary-only
6.53. The head underweights it.

This change makes three small, same-direction adjustments and nothing else:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.65. The baseline book leans on
  the residual-drift sleeve whose alpha estimate is the most robust of the
  two (Student-t weighting, depth discounting), instead of the primary
  sleeve's noisier drift read.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 65. The joint book stays a
  little closer to the daily reference opinion and a little further from the
  second, whole-prefix opinion, whose edge is regime-dependent.
- `strategy/execution.js`: `BAND` 1.4 -> 2.1. The hourly repricing ignores
  target moves smaller than 2.1x the per-unit trading cost instead of 1.4x:
  moves that small are mostly estimation noise, and paying fee + slippage +
  impact to chase them is negative-expectancy. Turnover is unchanged to
  three decimals; the trades that remain are the ones with signal behind them.

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample): candidate
Sharpe 6.84 vs head 6.70, delta +0.141 (SE 0.058, rho 0.997), mean gross
0.557, turnover 0.0030/h (1.000x head), delta at double costs +0.166, peek
ic_hour 0.004. The gain is positive on both 16-path halves (+0.090/+0.196)
and all four 8-path quarters, and stays positive under mirrored prices,
halved/doubled pool depth, a 12h clock shift and 0.7x/1.4x volatility
scaling of the samples. It is below the 0.335 margin the samples imply, so
this is a modest, robustness-first change, not a claimed breakthrough.
