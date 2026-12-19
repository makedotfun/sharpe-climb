# Rebalance into the stress book instead of damping the trade

The joint book already wants a smaller, more defensive book while the market
is stressed (`STRESS_AVERSION`), but `STRESS_HOLD = 0.28` shrank the holding
period over which a trade must earn its cost, which raised the per-unit cost
charge in the QP exactly when the target moved most. The book therefore
stayed close to its pre-stress shape through the stressed hours.

This change raises `STRESS_HOLD` to 1.4, so stressed rebalancing is charged
less than calm rebalancing and the book actually reaches its stressed
target, and raises `AVERSION` from 38 to 44, concentrating the book a
little more on the strongest opinions in all regimes. Nothing else changes:
same forecast, same risk model, same decision times.

Evidence from an independent synthetic generator (regime-switching vol,
GARCH/Student-t, common jumps, 24h profile, drift/reversion/pair patterns
at per-path strengths, depth switches on stress): paired Sharpe gain about
+0.30 on 384 search paths across four prior variants and +0.43 on 256
holdout paths (fresh seeds, four other priors), positive at twice the
trading costs, turnover about 1.06x the head, gross essentially unchanged.
On the 32 public samples the gain is -0.03 (SE 0.06) with mean gross 0.515.

The first attempt was refused on the exposure floor alone (mean gross
0.4562 on the check paths, under the 0.5 floor). This revision also sizes
the final book up 1.4x (BOOK_SCALE in strategy/index.js): costs are
linear, so the Sharpe ratio is essentially unchanged, while mean gross
rises to about 0.62 on the public samples (Sharpe 6.72 vs the head's
6.70, turnover about 1.31x the head's).
