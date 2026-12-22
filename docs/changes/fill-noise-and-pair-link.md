# More unhedgeable fill variance, less shared pair variance in the joint book

The joint book's variance-ahead model (`strategy/joint-book.js`) splits an
hour's variance into a market part, an own part, the JITOSOL/SOL shared part,
and the share that sits in the first five-minute step before a fill, which no
other symbol can hedge. Two of its calibration constants look off in the same
direction: the book treats the fill step as quieter, and the pair's shared
shocks as stronger, than the paths support.

- `FILL_NOISE`: 11/72 -> 16/72. The 11/72 figure is the variance share of a
  Gaussian first step. The generator's shocks are fat-tailed with jumps that
  hit many symbols at once, so more of an hour's variance is concentrated in
  the step a fill cannot hedge. Raising the share charges each leg for that
  unhedgeable variance in proportion to its beta squared, and slightly lowers
  the market and own variance scales it is netted from.
- `LINKED_VARIANCE`: 0.7 -> 0.4. This is the part of the pair's own variance
  their shared shocks explain at a link of one. At 0.7 the joint book hedges
  JITOSOL against SOL as if most of their own variance were common, on top of
  the execution layer's own JITOSOL/SOL variance multiplier and the pair
  tracker's spread tilt; the shared part is counted more than once, and the
  pair legs come out smaller and more offset than their signals warrant.

Nothing else changes: same signals, same decision times, same costs in the
objective. The book stays close to the head's (hourly return correlation
about 0.999 on the public samples), trades a little less, and holds a little
less gross.

Public samples (`tools/backtest.mjs`, 32 paths, in-sample): Sharpe 6.76
against the head's 6.70, a gain of about 0.06 (SE about 0.04), still positive
at double costs (about +0.07), turnover about 0.97x the head's, mean gross
0.53. The gain is positive on both 16-path halves, on the samples mirrored,
and on the samples started 72 and 144 hours later. That is a small,
consistent gain, not a large one; whether it clears the check's margin on
fresh paths is exactly what the check decides.
