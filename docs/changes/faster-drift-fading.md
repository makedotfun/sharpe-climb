# The drifts turn over with the regime: forget old hours faster, hold a larger book

The drift posterior in `drift-phases.js` faded old hours at 0.0005 per hour, so it averages over
roughly eighty days. The slow drifts it estimates persist for weeks and turn with the hidden
regime, which lasts a day to two weeks: an hour from last month says little about today's drift,
and the slow fade lags every turn, diluting the current drift with stale ones.

This change raises `FADING` to 0.006 per hour (a half-life of about five days), so the posterior
tracks the drift of the current regime, and lowers the joint book's `AVERSION` from 38 to 24: the
fresher forecast justifies a larger book, and at 38 the mean gross sat close to the 0.5 exposure
floor once the forecast moved faster.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 6.70 for the head, about 6.88 for this
change, a gain of about 0.18 at a return correlation of about 0.994 with the head, mean gross
0.543 against the head's 0.547, turnover slightly lower, and the gain stays positive with every
cost doubled. The same change also gains on two independently generated sets of 64 paths from a
separately written approximation of the DESIGN.md process (about +0.10 and +0.33), which is the
reason for sending it: the gain is not fitted to the public samples alone.
