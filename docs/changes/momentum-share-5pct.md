# Give the drift sleeve almost all of the gross

The head pairs its weekly momentum book (20% of the gross) with the daily L1-QP drift sleeve (80%).
The sleeve is the stronger of the two: it is rebuilt every day on robust residual drift estimates and its
trading cost sits inside its objective, so it only trades where the expected drift pays for the trade.
The momentum book, a weekly cross-sectional momentum rank, is the weaker book on the public samples
(standalone Sharpe about +3.1, against the sleeve-only book at about +6.2) and it dilutes the blend:
the 63/37 split scored about 4.4, the 20/80 split about 5.9. This change moves the split to 5%
momentum and 95% sleeve — keeping a toe in momentum for diversification, but letting the sleeve
carry the book. Nothing else changes: one constant, `HEAD_SHARE` 0.20 -> 0.05.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 5.93 for the head, 6.20 for this change,
a gain of about +0.27 at a return correlation of about 0.98 with the head, lower turnover (0.90x),
2x-costs gain +0.37 (pass), deterministic, floors pass. The gain is uneven across the two
16-path halves (+0.03 / +0.50): the momentum book drags mainly in the second half's regime,
so the gain on unseen paths is uncertain and this change is a modest one-point-sized candidate,
not a large one.
