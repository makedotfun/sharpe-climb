# Give the drift sleeve most of the gross

The head pairs its weekly momentum book (63% of the gross) with the daily L1-QP drift sleeve (37%). The sleeve is the
stronger of the two: it is rebuilt every day on robust residual drift estimates and its trading cost sits inside its
objective, so it only trades where the expected drift pays for the trade. The momentum book trades its whole weekly
turn at full cost. This change moves the split to 20% momentum and 80% sleeve; nothing else changes.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 4.41 for the head, about 5.9 for this change, a gain of about
1.5 at a return correlation of about 0.9 with the head, positive on both 16-path halves, with lower turnover.
