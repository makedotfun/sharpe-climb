# Trust the reference book more, and trade it less often

Three constants move together, all in the same direction: the daily reference
book is given more say against the hourly forecast, and small repricings of it
are no longer traded.

- `strategy/joint-book.js`: `REFERENCE` 55 -> 85. In the final joint book the
  reference book's implied returns are weighted more heavily against the
  whole-prefix forecast, so the result stays closer to the reference.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.65. The anchor sleeve (the slower
  of the two daily sleeves) carries more of the combined reference book.
- `strategy/execution.js`: `BAND` 1.4 -> 3.5. The execution layer skips a leg
  whose move is under 3.5x its estimated cost instead of 1.4x, so it stops
  paying fees and impact for repricings too small to earn them back.

The reasoning is cost-side, not signal-side: the head turns over about
0.0030/h and pays about 0.0064 per path, and each of these moves either
defers to the slower book or declines a small trade. Turnover falls rather
than rises, so the double-cost check is not the binding constraint.

Evidence (in-sample, and stated as such): on the 32 public samples the
candidate scores Sharpe 6.94 against the head's 6.70 (paired delta +0.241,
SE 0.080, rho 0.994; delta at double costs +0.311, turnover 0.967x). On the
same samples mirrored (every price inverted, so every drift flips sign) the
candidate scores -0.53 against -0.88 (delta +0.350, SE 0.131, rho 0.993;
double-cost delta +0.319, turnover 0.934x). The gain appearing in both
directions is the point: it does not depend on which way the sample drifts
ran. Mean gross stays above the floor in both (0.557 and 0.591).
