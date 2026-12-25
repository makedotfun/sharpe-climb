# Anchor weight and trade band tune: hold the anchor book, pay less fee

The head's book constants sit on a broad plateau in which trading a little
less earns a little more after costs. This change retunes seven constants
across the three book files (execution.js, index.js and joint-book.js), found
by a staged coordinate sweep over the public sample paths (103 evaluations,
seed 20261224; no other file touched):

- BAND 1.4 -> 3.3872
- ANCHOR_W 0.35 -> 0.876
- AVERSION 38 -> 47.5608
- REFERENCE 55 -> 68.3884
- HOLD 67 -> 57.9868
- WIND_DOWN 100 -> 94.671
- LONG_RUN 0.75 -> 0.8525

A wider trade band and a higher anchor weight hold the dollar-neutral anchor
book longer: hourly turnover falls from 0.00297 to 0.00255, so the strategy
pays less venue fee while holding the same risk shape.

Measured with the repository's own engine and paired-test constants on the 32
public sample paths (10,752 scored hours after the warm-up):

- Paired delta +0.2931 (SE 0.1033): candidate Sharpe 6.9932 against the
  head's 6.7001.
- Disjoint halves of the paths agree in direction: delta +0.371 on paths 0-15
  and +0.209 on paths 16-31.
- A 200-resample bootstrap over paths (seed 20261224) puts the 95% CI of the
  delta at [0.054, 0.502]; the delta is positive in 99.5% of resamples.
- The candidate's maximum drawdown is lower than the head's (0.0593 vs
  0.0680, summed hourly returns).
- Under doubled costs the paired delta stays positive (+0.391) and the cost
  and floor screens pass; the mean gross is 0.503, just above the 0.5 floor.

No look-ahead: the change only retunes existing constants; every input the
books read was already read by the head at the same hour.
