# Weight the anchor sleeve heavily in the daily blend

The baseline sleeve blends two daily QP books: the anchor book (anchor alpha/covariance with a weekly
momentum share) and the primary drift book. At the head the anchor book carries only 35% of the blend
(ANCHOR_W = 0.35) and inside it the raw weekly momentum book carries 20% (ANCHOR_MOM = 0.2). Sweeping
the blend weights on the public samples, the anchor book is consistently the stronger of the two: raising
its share improves the Sharpe ratio monotonically up to about 0.9, and halving the raw momentum share
inside it helps a little more. This change sets ANCHOR_W = 0.9 and ANCHOR_MOM = 0.1; nothing else changes.

Public samples (tools/backtest.mjs, 32 paths, candidate vs head): Sharpe 6.88 vs 6.70 for the head
(delta about +0.18), mean gross 0.566 vs 0.547, turnover essentially unchanged (ratio 1.00), and the
gain survives doubled costs (delta about +0.18 under stress). In-sample only; the desk's fresh paths decide.
