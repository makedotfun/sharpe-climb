# Weight the current variance more, trust the raw head and anchor sleeves more

The joint book's variance ahead mixes the long-run variance at weight 0.75
(`LONG_RUN`) against the current one, so the book sizes positions mostly by
how volatile the whole prefix has been rather than by the regime it is in.
This change lowers `LONG_RUN` to 0.5, giving the current variance an even
share. In `index.js` the raw head blend rises from 0.5 to 0.7
(`RAW_HEAD_W`) and the anchor sleeve's weight from 0.35 to 0.5
(`ANCHOR_W`), so the reference the joint book is pulled toward leans more on
the two slower sleeves. In `execution.js` the daily step goes from 0.88 to
1.0 (`STEP_DAY`, trades reach their target the same day instead of lagging
it) and the uncertain-regime risk aversion from 26.5 to 33 (`GAMMA`), so
the book is smaller exactly when the depth readings stop agreeing.

Evidence: on the 32 public samples the gain is about +0.05 Sharpe at mean
gross 0.558. On ten independently generated sets (48-64 paths each, varied
pattern strength, volatility, lift and regime length, from a separately
written approximation of the DESIGN.md process) the gain is positive on
every set, between +0.02 and +0.49, and stays positive with costs doubled
on the samples and most generated sets. Earlier attempts on this branch
that only moved the drift fading and the joint book's aversion were refused
with negative hidden gains, so this attempt changes different levers and
reverts those.
