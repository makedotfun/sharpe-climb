# Anchor tilt, stronger cost penalty, wider execution band

Four constant changes, no structural change:

- `ANCHOR_W` 0.35 -> 0.8: weight the anchor sleeve more heavily against the primary sleeve in the daily reference book.
- `OUTER_HEAD_W` 0.3 -> 0.45: blend the reference closer to the head book and less toward the challenger book.
- `CM_BASE` 0.08 -> 0.2: raise the challenger QP's base cost multiplier so thin-pool churn is priced harder.
- `BAND` 1.4 -> 2.8: widen the execution deadband (in units of per-symbol cost) so small repricing steps do not trade.

On the 32 public sample paths (in-sample, proves nothing): candidate Sharpe 7.01 vs head 6.70, delta 0.314, rho 0.9927, mean gross 0.550, turnover 0.986x head, delta at 2x costs 0.319. Split halves (even/odd paths) give delta 0.166 / 0.489; first/second halves 0.290 / 0.343. Neighbouring parameter values give delta 0.25-0.31, so this is a plateau rather than a spike, but the values were selected on the public samples and may not transfer to the hidden prior.
