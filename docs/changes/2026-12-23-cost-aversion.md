# Raise internal cost aversion across layers to cut turnover

## What changed

Five constants, one mechanism: the head strategy's internal cost/turnover
penalties are set well below the true trading cost, so every layer trades
more often than the edge justifies. Turnover cost is roughly a fifth of
gross return on the public samples. This change raises the internal cost
aversion in each layer instead of touching any signal:

- `strategy/execution.js`: `BAND` 1.4 → 3.0 (wider no-trade band in the
  execution re-pricing layer)
- `strategy/challenger.js`: `CM_BASE` 0.08 → 0.3, `CM_ADAP` 0.15 → 0.5
  (higher cost multiplier in the challenger L1-QP)
- `strategy/index.js`: `DAILY_L2` 1.8 → 3.0 (stronger daily turnover
  penalty in the baseline QP), `RAW_HEAD_W` 0.5 → 0.7 (more weight on the
  cost-aware blended reference)

This supersedes the previous attempt on this branch (`COST_MULT`
0.11 → 0.16 alone, judged not_reproduced with Δ=0.0581 vs margin 0.2448);
that change is reverted here because raising only the baseline QP cost
multiplier saturated quickly and interacted badly with the other layers.

## Why

- Each of the five changes was tested alone and in combination on the
  public sample paths, a sign-mirrored copy of the samples, and two
  independently generated synthetic path sets built from the documented
  generator modes (slow drift, fair-value mean reversion, JITOSOL–SOL
  spread reversion). Only changes that were positive on all four sources
  and smooth in their neighborhood were kept.
- Changes that looked good on samples but reversed on synthetic paths
  (e.g. joint-book `REFERENCE` 55 → 80, challenger `CHAL_GAMMA` 3.5 → 2.2)
  were rejected as sample overfit.
- Estimated ΔSharpe vs head: +0.147 (samples), +0.137 (mirrored),
  +0.199 / +0.233 (synthetic sets). Sample mean gross 0.533 (floor 0.5),
  turnover ratio 0.95, double-cost Δ still positive on every source
  (+0.147 to +0.296). Return correlation with head ≈ 0.996 on samples.

## Risk

Sample Δ estimates are noisy (SE ≈ 0.07 on 32 paths) and the synthetic
generator is an approximation, so the true Δ on fresh paths may be
smaller. Gross sits closer to the 0.5 floor than head (0.533 vs 0.547 on
samples). No signal, sizing rule, or lookahead surface was changed.
