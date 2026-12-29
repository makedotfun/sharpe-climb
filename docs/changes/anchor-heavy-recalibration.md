# Anchor-heavy recalibration of the sleeves

The head's baseline book mixes the anchor sleeve at 35% against the primary
drift sleeve, the challenger QP is comparatively risk-averse with a low
cost multiplier, the execution layer trades inside a narrow band, and the
joint book leans only moderately on the reference book. Each of those
settings, moved one at a time, left a little on the table in the same
direction; this change moves them together:

- `index.js`: anchor sleeve weight 0.35 -> 0.8 in the baseline blend.
- `joint-book.js`: reference weight 55 -> 90, wind-down horizon
  100 -> 200 hours, long-run variance weight 0.75 -> 0.9.
- `challenger.js` / `challenger-state.js`: challenger risk aversion
  3.5 -> 2.5, base cost multiplier 0.08 -> 0.2, 240h correlation blend
  0.8 -> 0.5, residual-drift weight 0.85 -> 1.0, and the JITOSOL-SOL
  spread tracker half-life 96h -> 48h.
- `execution.js`: trade band 1.4 -> 3.0, so the book churns less.
- `drift-phases.js`: no-drift prior share 0.25 -> 0.1 and weak-phase
  drift strength 0.65 -> 0.55, widening the weak/strong contrast.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 7.05 vs head 6.70,
paired delta +0.352 (SE 0.120, rho 0.988), mean gross 0.572, turnover
0.96x the head's, delta at double costs +0.412, deterministic. The same
samples mirrored (log prices inverted) give +0.366, both 16-path halves
are positive (+0.325 / +0.377), and shifting the start hour by 6/12/18h
gives +0.108 / +0.215 / +0.211. In-sample, as always; the check decides
on fresh paths.
