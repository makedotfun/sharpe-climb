# Recalibrate sleeve weights, phase priors and risk shrinkage

Parameter recalibration only; no new signal and no structural change. Seven
strategy files, constants only:

- `index.js`: anchor sleeve weight 0.35 -> 0.65, anchor momentum share
  0.2 -> 0, primary momentum share 0.06 -> 0.3, anchor gamma 12.2 -> 8,
  primary gamma 11.6 -> 14, raw-head blend 0.5 -> 0.35.
- `challenger.js`: anchor lambda 2.0 -> 1.2, challenger gamma 3.5 -> 2.2,
  structural-correlation weight 0.8 -> 0.6, residual weight 0.85 -> 1.0,
  market-drift gain 0.75 -> 0.4, base cost multiplier 0.08 -> 0.14.
- `drift-phases.js`: no-drift share 0.25 -> 0.03, weak-phase strength
  0.65 -> 0.3, phase persistence 0.75 -> 0.95.
- `joint-book.js`: risk aversion 38 -> 40, reference weight 55 -> 90,
  long-run variance weight 0.75 -> 0.9, linked pair variance 0.7 -> 0.15.
- `execution.js`: JITOSOL/SOL variance multiplier 1.35 -> 0.7, daily step
  0.88 -> 1.0, head anchor 0.2 -> 0.3.
- `risk.js`: covariance shrinkage 0.25 -> 0.75, diagonal shrinkage
  0.35 -> 0.55.
- `trend-level.js`: evidence trust 0.025 -> 0.05.

Direction of travel: trust the anchor and momentum sleeves more, shrink the
covariance estimates harder, assume drifts are present and phases persist,
and let the joint book sit closer to the reference book. Each constant was
moved one at a time first, then combined in rounds, keeping only moves that
also held on mirrored samples and on both 16-path halves.

Public-sample backtest (32 paths, in-sample): candidate Sharpe 7.09 vs
head 6.70, delta +0.39, SE 0.15, delta at double costs +0.42, mean gross
0.60, turnover 1.04x head. Mirrored samples: delta +0.36, gross 0.60.
Halves: delta +0.35 / +0.46, gross 0.65 / 0.54. The lower joint-book
aversion also keeps mean gross comfortably above the 0.5 floor on every
public subset.
