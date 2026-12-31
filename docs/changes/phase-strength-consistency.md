# Phase-strength and prior-weight consistency

The drift posterior reads a path's drift at phase strengths WEAK 0.65 /
STRONG 1.35 around an average of one, while the forecast it feeds treats
the coming drift as lasting at close to its average strength. This change
narrows the phase spread to WEAK 0.8 / STRONG 1.2, and lightens one more
starting prior: the challenger's beta prior from 48 to 12 hours of
returns, the same correction that helped the volatility betas
(BETA_HOURS 40 to 10) and the stress level (STRESS_HOURS 24 to 6).

Kept from earlier attempts, which passed the gross floor: stressed drift
and pair evidence at half weight (IN_STRESS 0.2 to 0.5 in both
posteriors), GROSS_BONUS 4.1e-5 to 5.3e-5, LONG_RUN 0.75 to 0.9.

Evidence: on a calibrated synthetic generator the pooled delta over 768
paths is +0.005 (holdout seeds included; the previous candidate's base
was -0.077 on the same holdout), delta at double costs +0.021, turnover
1.05x the head. On the 32 public samples delta is -0.003, delta at
double costs -0.004, mean gross 0.572, turnover 1.02x.
