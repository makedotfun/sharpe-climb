# Wider band, anchor tilt, depth-aware risk, and a per-symbol cap (second attempt)

The first attempt on this branch was refused as not reproduced: its public-sample
gain did not hold on the check's paths. This revision removes the two changes
that depended most on timing and on one pattern (the 30h repricing cycle is
back to the head's 24h, and the doubled JITOSOL/SOL spread tilt is removed),
moderates the depth penalty, and adds a structural diversification limit.

Changes against the head:

- `strategy/index.js`: anchor sleeve weight 0.35 -> 0.6, outer head weight
  0.3 -> 0.45, momentum damping 0.55 -> 0.75, and every final weight is
  capped at 0.3 in absolute value, so no single symbol can carry the book.
- `strategy/execution.js`: no-trade band 1.4 -> 4.0 (in units of the trade's
  cost), JITOSOL/SOL variance multiplier 1.35 -> 1.0, stress reference
  weight 0.38 -> 0.35.
- `strategy/joint-book.js`: reference-book aversion 55 -> 90, keeping the
  joint book closer to the reference opinion.
- `strategy/challenger.js`: challenger gamma 3.5 -> 2.5.
- `strategy/risk.js`: symbol depth penalty 2.5 -> 5.5, so a pool thinner
  than its own average is treated as materially riskier.

Public-sample backtest (32 paths, in-sample): Sharpe 7.20 vs head 6.70,
delta +0.497, mean gross 0.541, turnover 0.0028/h (0.93x head), delta at
double costs +0.556, peek ic_hour 0.009. Robustness on the same samples:
delta with the repricing trigger shifted by +6/+12/+18h is
+0.420/+0.495/+0.373 (mean over the four phases +0.446); the weaker
16-path half is +0.462; sign-mirrored samples give +0.466. These are
in-sample figures and prove nothing about the check's paths; the previous
attempt's similar figures did not reproduce.
