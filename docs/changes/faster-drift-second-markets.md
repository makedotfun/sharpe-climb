# Read the drifts faster, decide more often

The head was built on the first markets. On the second markets'
public samples (`public-v2`) the learnable moves are faster: past
24-hour cross-sectional returns predict the next day far more
strongly than on the old samples, and variance ratios sit above one
at day horizons instead of below. This change recalibrates the
existing sleeves to that clock, with no new signals:

- Drift phases (`drift-phases.js`): old hours fade twice as fast
  (FADING 0.0005 -> 0.001) and the weak/strong phase strengths
  spread a little wider (WEAK/STRONG 0.65/1.35 -> 0.60/1.40), so
  the posterior follows a drift that turns over in days rather than
  weeks.
- Challenger state (`challenger-state.js`): the beta-residual drift
  estimate forgets with a 72-hour half-life instead of 144.
- Joint book (`joint-book.js`): decisions every 4 hours instead of
  12 (besides stress switches), so the book reprices while a fast
  drift is still there to earn.

Measured with an independent mock engine (not the campaign runner):
on the 32 public-v2 sample paths the Sharpe delta over the head is
about +0.43 against the current head (paired SE about 0.16 on those
paths, mean gross 0.91, mean book move 0.093, delta at doubled
costs about +0.20). On own
synthetic generators with faster, stronger drifts across five
process variants and two seed batches (64 paths each) the delta was
positive in every set. The synthetic figures come from a guessed
generator and are not a promise about the house paths.
