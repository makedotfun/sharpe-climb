# Fair-value reversion in the joint forecast, cheaper trading

The joint forecast carried slow drifts and the JITOSOL/SOL pair, but no level
state for prices reverting toward a moving fair value over days. This change
adds that third pattern as an evidence-gated overlay in `forecast()`, and
makes the joint book trade a little less eagerly:

- Each symbol's residual log return (market factor removed with the fitted
  betas and idiosyncratic variances) is accumulated with a 72-hour decay,
  giving a decay-weighted deviation of its residual log price from its slow
  level.
- The reversion speed is estimated from the prefix itself: a pooled,
  variance-weighted regression of each hour's residual return on the
  deviation before it. The speed used is the estimate shrunk by 2 standard
  errors and floored at zero (capped at 0.006/hour), so paths with no
  detectable reversion get no overlay at all. The resulting alpha is capped
  at ±2 bp/hour and added to the drift forecast before the joint
  mean-variance problem settles costs, gross and hedging once.
- `GROSS_BONUS` rises from 4.1e-5 to 5.5e-5 so the overlay does not shrink
  the book toward the 0.5 mean-gross floor, and the bonus is scaled by the
  inverse square root of the outlook variance scale, so gross is filled
  where it is cheap in risk rather than in stressed or trending hours.
- `HOLD` falls from 67 to 55 hours: a trade must earn its cost sooner, which
  widens the no-trade band, cuts turnover by about an eighth and keeps the
  gain positive when every cost is doubled.
- In `drift-phases.js`, `FADING` doubles to 0.001/hour, so old hours say
  less about today's drift.

Evidence: on the 32 public samples the change is small and positive
(ΔSharpe ≈ +0.02, gross 0.54, double-cost Δ ≈ +0.06). On an independent
generator built from DESIGN.md's description (regime-switching volatility,
slow drifts, fair-value reversion, pair spread), across six prior settings
(including reversion switched off, where it is neutral) and two seed sets
it gains +0.02 to +0.91 Sharpe with double-cost gains throughout. A
fixed-strength version of the overlay was rejected: it gained more when
reversion was present but lost −0.16 to −0.58 when absent. Shifting weight
from the reference book to the forecast, or raising risk aversion, gained
on the independent generator but lost on the public samples, so the head's
calibration there is kept.
