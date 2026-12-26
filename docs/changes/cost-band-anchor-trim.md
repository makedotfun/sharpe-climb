# Wider execution band, stronger cost penalty, trimmed anchor weight

Three constant changes, no structural change:

- `BAND` 1.4 -> 2.8: widen the execution deadband (in units of per-symbol cost) so small repricing steps do not trade.
- `CM_BASE` 0.08 -> 0.16: raise the challenger QP's base cost multiplier so thin-pool churn is priced harder.
- `ANCHOR_W` 0.35 -> 0.25: trim the anchor sleeve's weight against the primary sleeve in the daily reference book.

This revises the previous attempt (anchor tilt to 0.8, outer head blend 0.45, CM_BASE 0.2, BAND 2.8), which the desk check refused as not reproduced (hidden delta -0.124). The cost-side changes are kept because they only reject trades whose expected gain is below their modelled cost; the directional anchor tilt is reversed to a small trim.

On the 32 public sample paths (in-sample, proves nothing): candidate Sharpe 6.82 vs head 6.70, delta 0.120, SE 0.058, rho 0.9972, mean gross 0.531, turnover 0.960x head, delta at 2x costs 0.135. Split halves (even/odd paths) give delta 0.085 / 0.168; first/second halves 0.053 / 0.193.
