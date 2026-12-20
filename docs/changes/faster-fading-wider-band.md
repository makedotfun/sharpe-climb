# Forget stale drift evidence faster, skip tiny execution trades, keep the gross

Three small, linked calibrations, nothing structural:

- `strategy/drift-phases.js`: `FADING` 0.0005 -> 0.002. An hour's weight in
  the drift posterior now halves every ~347 hours instead of ~1386. The
  drifts and the regime that scales them last days to a couple of weeks, and
  a path is only 672 hours long, so evidence from the warm-up should not
  weigh nearly as much as last week's by the end of the scored window.
- `strategy/execution.js`: `BAND` 1.4 -> 3.5. The execution layer no longer
  trades an adjustment smaller than 3.5x its per-unit cost; those micro
  trades pay the venue fee and impact for a book change too small to earn it
  back before the next daily reference.
- `strategy/joint-book.js`: `AVERSION` 38 -> 32. The first two changes
  shrink the book a little (less stale drift conviction, fewer micro
  trades); a slightly lower risk aversion on the forecast opinion restores
  the mean gross exposure to about the head's level instead of drifting
  toward the 0.5 floor.

Evidence (public samples, in-sample): the 32 sample paths show Sharpe 6.91
against the head's 6.70; the same paths mirrored and time-shifted (128
variants) show a gain of about 0.14, and with a later scored window about
0.19, at roughly the head's gross exposure and turnover, with the gain
still positive at double costs. A number on public samples proves nothing
about the check's fresh paths; the reasons above are the claim.
