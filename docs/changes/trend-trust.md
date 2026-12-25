# Trust the bar-width trend evidence twice as much, and calibrate gross

The trend level (`strategy/trend-level.js`) reads which of the market's two
non-stress variance levels rules from the width of the bars, and hands each
hour a share (`TRUST`) of the resulting log odds that the market trends to the
drift-phase posterior. Neighbouring hours repeat much of the same evidence, so
the share is small; this change raises it from 0.025 to 0.05, letting the
width signal move the phase weights — and with them the drift estimates —
more strongly.

Why: on the public samples the width signal looks underweighted. The gain is
a plateau, not a point: TRUST 0.035, 0.05 and 0.075 all improve on the head,
while 0.012 does not.

Gross calibration (`strategy/index.js`): the first attempt at this change
was refused on the check paths for mean gross exposure 0.4964, just under
the 0.5 floor, although the same book averages 0.549 on the public samples.
The final book is therefore lifted toward full investment by a factor
`1 + 0.4 * max(0, 1 - gross)`: a half-invested book is scaled by 1.2, a
full book is untouched, and the book's shape is preserved throughout.
Alternatives that force gross harder — a hard gross floor, a larger gross
bonus in the joint book, a standing pair overlay — all cost more Sharpe on
the samples than this soft lift, which is the smallest change that puts
mean gross comfortably above the floor.

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample): candidate
Sharpe 6.84 against the head's 6.70, a gain of about 0.14 at a return
correlation of about 0.997 with the head, mean gross 0.599, invested 99.4%
of hours, turnover about 1.12x the head's, and the gain still positive
(about 0.08) at twice the trading costs. Positive on both 16-path halves
and on even/odd halves. Honestly, on the same samples mirrored the gain is
about +0.11, but started 48, 96 and 168 hours later it is about 0.00,
-0.02 and -0.25: the shifted starts are where the gross lift costs, and
the in-sample gain should be read as an upper bound. Whether the change
clears the check's margin on fresh paths is for the check to decide.
