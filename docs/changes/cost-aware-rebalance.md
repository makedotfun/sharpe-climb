# Cost-aware rebalancing and a less timid joint book

The head under-trades its own opinions: the execution layer's no-trade band
(1.4x the per-symbol cost estimate) lets small, cost-dominated adjustments
through, while the joint book's risk aversion (38, on top of the reference
pull of 55) keeps gross exposure near 0.55, well under the cap, and its
67-hour hold horizon makes it pay for trades too slowly.

This change recalibrates those dials together, nothing structural:

- `execution.js`: no-trade band 1.4 -> 3.4 times the cost estimate, so the
  reference book only moves where the expected gain clears venue fee,
  slippage and pool impact by a wide margin.
- `joint-book.js`: risk aversion 38 -> 12 and reference pull 55 -> 100
  (trust the reference book more, hold a fuller book, mean gross about
  0.60), hold horizon 67 -> 50 hours so trades must earn their cost sooner.
- `challenger.js`: QP cost multiplier 0.08 -> 0.18 and gamma 3.5 -> 2.7.
- `index.js`: outer head weight 0.30 -> 0.42, anchor sleeve weight
  0.35 -> 0.46, primary momentum share 0.06 -> 0.12.

Evidence (official `tools/backtest.mjs` engine): on the 32 public samples
Sharpe 6.99 against the head's 6.70. Because the samples are in-sample, the
same change was also run on the samples mirrored and started at four other
hours of the day (8 variants, 256 path-runs): the gain is positive in every
variant (+0.23 to +0.38, pooled +0.31), turnover is 0.93x the head's, and
the gain at doubled costs is larger (+0.52), as expected for a change whose
point is trading less where it does not pay.
