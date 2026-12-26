# Anchor-first recalibration: trust the anchor sleeve, hold the reference harder

The head blends its baseline book 35/65 between the anchor sleeve and the
primary drift sleeve, then lets the joint book move away from that reference
with a reference aversion of 55. On the public samples the anchor sleeve is
the steadier of the two opinions: raising its share, and holding the joint
book closer to the resulting reference, both raise the Sharpe ratio, and the
two moves add up instead of cancelling.

This change recalibrates five constants and nothing else:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 1.0 (the baseline book is the
  anchor sleeve alone) and `ANCHOR_GAMMA` 12.2 -> 18 (the anchor QP trades
  a little less aggressively per unit of alpha).
- `strategy/joint-book.js`: `REFERENCE` 55 -> 100 (the joint book stays
  closer to the reference opinion).
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 -> 2.0 (the challenger sleeve
  is allowed a larger book per unit of alpha).
- `strategy/execution.js`: `BAND` 1.4 -> 2.2 (a wider no-trade band, so
  small repricings do not pay the venue fee).

Evidence (tools/backtest.mjs engine, 32 public samples plus their
sign-mirrored copies, 64 paths): Sharpe gain about +0.30 over the head
(aafda5b), standard error about 0.08, return correlation 0.99, mean gross
0.575 against the head's 0.549, turnover unchanged, and the gain stays
about +0.37 with every cost doubled. The gain is positive on the original
samples (+0.30) and on the mirrored copies (+0.29) separately, so it is
not a bet on the samples' direction. All of it is in-sample; the check's
paths come from the hidden prior.
