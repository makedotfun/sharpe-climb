# Wider band, anchor tilt, depth-aware risk, and per-symbol caps (third attempt)

The first attempt on this branch was refused as not reproduced. The second
removed the timing-dependent changes and capped every weight at 0.3. This
revision keeps that structure, replaces the flat cap with per-symbol caps
(thinner, higher-volatility pools carry less of the book), and lengthens the
execution horizon over which a trade has to earn its cost.

Changes against the head:

- `strategy/index.js`: anchor sleeve weight 0.35 -> 0.6, outer head weight
  0.3 -> 0.45, momentum damping 0.55 -> 0.75, and final weights are capped
  per symbol (0.35 for CBBTC/SOL/WETH, 0.32 for JITOSOL, 0.22 for the rest).
- `strategy/execution.js`: no-trade band 1.4 -> 4.0 (in units of the trade's
  cost), JITOSOL/SOL variance multiplier 1.35 -> 1.0, stress reference
  weight 0.38 -> 0.35, cost horizon 192 -> 256 hours.
- `strategy/joint-book.js`: reference-book aversion 55 -> 90.
- `strategy/challenger.js`: challenger gamma 3.5 -> 2.5.
- `strategy/risk.js`: symbol depth penalty 2.5 -> 5.5.

Public-sample backtest (32 paths, in-sample): Sharpe 7.34 vs head 6.70,
delta +0.643, mean gross 0.560, turnover 0.0029/h (0.96x head), delta at
double costs +0.642, peek ic_hour 0.011. Robustness on the same samples:
repricing trigger shifted by +6/+12/+18h gives +0.588/+0.578/+0.558 (mean
over the four phases +0.592); the weaker 16-path half is +0.479;
sign-mirrored samples give +0.497. These are in-sample figures and prove
nothing about the check's paths; the first attempt's similar figures did
not reproduce.
