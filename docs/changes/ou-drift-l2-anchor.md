# Bayes-Gated Hourly Student-t Exponential OU Drift with Covariance-Metric Head Anchoring

## Summary

Adds a causal hourly Student-t exponentially-weighted idiosyncratic drift estimator (`strategy/ou-drift.js`) with a ~20-hour decay half-life (`LAMBDA = 0.035`) gated by its online one-step-ahead predictive log-likelihood ratio against zero drift (`PRIOR_ODDS = 4`), and blends it into `strategy/joint-book.js` via L2 covariance-metric anchoring (`HEAD_ANCHOR = 480`, `OU_HOLD = 85`) around the existing head book, updated every 2 hours.

## Motivation

On the v2 markets, idiosyncratic return autocorrelation decays exponentially with a ~24–30 hour half-life rather than persisting across weeks. The existing drift-phase estimator uses a 58-day fading rate (`FADING = 0.0005`) and 12-hour update cadence, which lags fast-evolving drifts. Online predictive Bayes-factor gating activates the fast OU drift when a path exhibits causal short-to-medium-horizon drift persistence and shrinks cleanly toward the head book on weak-drift or constant-drift paths. Anchoring in the covariance metric focuses the <= 0.10 book-move budget on the highest risk-adjusted disagreements while keeping turnover and 2x-cost behavior tightly controlled.
