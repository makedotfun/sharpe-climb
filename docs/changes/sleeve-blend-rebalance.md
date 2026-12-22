# Sleeve rebalance: anchor-minus-primary spread, cheaper execution, joint-book trust

Blend, execution and joint-book constants move toward the anchor sleeve and
away from the noisier primary drift sleeve, with faster, cheaper repricing:

- `ANCHOR_W` 0.35 -> 2.0, `OUTER_HEAD_W` 0.3 -> 0.35, `RAW_HEAD_W`
  0.5 -> 0.7, `ANCHOR_GAMMA` 12.2 -> 16: the reference book is the anchor
  sleeve (fair-value/drift QP with stress covariance) minus a share of the
  primary drift book, which on its own dilutes the anchor; the challenger
  keeps the larger share of the daily reference.
- `CHAL_GAMMA` 3.5 -> 1.5, `B_RES_W` 0.85 -> 1.0, `MKT_DRIFT_GAIN`
  0.75 -> 0.5: the challenger QP takes larger positions per unit of its
  beta-residual drift signal and trusts the residual book more, while
  leaning less on the market-wide drift component.
- `JS_MULT` 1.35 -> 0.3, `STEP_DAY` 0.88 -> 0.95: execution repricing
  penalises diagonal variance far less and steps closer to target each day,
  so the book the joint layer sees tracks the forecast instead of lagging it.
- `REFERENCE` 55 -> 70, `HOLD` 67 -> 45, `LONG_RUN` 0.75 -> 0.8,
  `GROSS_BONUS` 4.1e-5 -> 5.5e-5, `AVERSION` 38 -> 44: the joint book
  trusts the reference more, requires trades to earn their cost over a
  shorter horizon (drifts rotate over weeks, not months), fills gross
  where it adds least risk, and prices hourly variance a little higher.
- `ROBUST_NU` 1.35 -> 1.8: drift estimation clips shocks less aggressively.

In-sample on the 32 public samples (`node tools/backtest.mjs --head <head>`):
head Sharpe 6.70, candidate 7.35, delta +0.65 (SE 0.220, rho 0.964).
Both sample halves are positive (+0.65 / +0.67), the gain survives double
costs (+0.79), turnover falls to 0.90x head, mean gross 0.565, peek 0.008.
This is in-sample evidence only; the desk's fresh paths decide.

Second stage: the joint forecast trusts recent drift evidence more and
extrapolates regimes less, and the pair is priced once.

- `drift-phases.js`: `FADING` 0.0005 -> 0.0015 (old hours say less about
  today's drift), `STRONG` 1.35 -> 1.6 (trending phase drifts are stronger
  relative to weak), `LASTING` 0.75 -> 0.4 (the present phase's excess is
  carried forward less).
- `joint-book.js`: `LASTING_LIFT` 0.75 -> 0 (present trend-level excess
  variance is not extrapolated), `WIND_DOWN` 100 -> 200.
- `pair.js`: `USUAL_LINK` 0.35 -> 1.0 (JITOSOL/SOL own shocks start from a
  high shared-shock prior), `AHEAD` 100 -> 50 (spread reversion averaged
  over two days, not four).
- `execution.js`: the duplicate pair tilt is removed; the joint book
  already prices the spread.

In-sample on the 32 public samples: head Sharpe 6.70, candidate 7.49,
delta +0.79 (SE 0.226, rho 0.960). Both halves positive (+0.71 / +0.86
even/odd, +0.79 / +0.80 first/last 16), double-cost delta +0.90,
turnover 0.91x, mean gross 0.563, peek 0.010. Mirrored samples (prices
inverted) also gain: delta +0.71. This is in-sample evidence only; the
desk's fresh paths decide.
