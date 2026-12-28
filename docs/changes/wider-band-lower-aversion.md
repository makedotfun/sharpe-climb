# Wider execution band, lower joint-book aversion

The head reprices its reference book every hour and trades any leg whose
target moves by more than 1.4 times that symbol's unit cost, while the joint
book's risk aversion of 38 keeps mean gross near 0.55, close to the 0.5
floor. Small hourly repricings mostly pay the venue fee, slippage and pool
impact for noise, and the thin book leaves the drift and pair opinions
under-expressed.

This change widens the execution no-trade band to 3.5 times unit cost and
lowers the joint book's aversion to 17, so the book carries more of the
opinions it already holds while trading less of their hourly jitter.
Nothing else changes.

Public samples (tools/backtest.mjs, 32 paths): candidate Sharpe 6.91
against the head's 6.70, a gain of 0.21 at a return correlation of 0.995,
mean gross 0.62, turnover 1.12x the head's, and a gain of 0.29 with every
cost doubled. The same samples circularly shifted by 72 and 168 hours and
mirrored in log price also gain (+0.04, +0.02, +0.16, +0.04), so the gain
is not one alignment of the public paths.
