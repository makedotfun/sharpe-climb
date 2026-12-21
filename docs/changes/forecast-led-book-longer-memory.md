# Let the forecast lead, remember longer, trade the small adjustments

One finding: the joint book shrinks too hard toward the reference book and
forgets drift evidence too fast; loosening both, while keeping gross up,
should raise Sharpe.

- `strategy/joint-book.js`: `REFERENCE` 55 -> 20. The reference book's
  implied returns now carry about half the weight of the forecast opinion
  instead of half again as much. The sleeves behind the reference book are
  themselves shrunk estimates; shrinking toward them a second time at 55
  against a forecast aversion of 38 double-counts caution.
- `strategy/joint-book.js`: `AVERSION` 38 -> 30, so total aversion falls
  from 93 to 50 and mean gross stays at or above the head's instead of
  drifting toward the floor as the reference pull weakens.
- `strategy/drift-phases.js`: `FADING` 0.0005 -> 0.0002. An hour's weight
  in the drift posterior halves every ~3466 hours instead of ~1386, so
  warm-up evidence still counts late in the 504-hour scored window;
  drifts that persist for days to weeks are estimated from more of the
  prefix.
- `strategy/execution.js`: `BAND` 1.4 -> 0.8. Adjustments down to 0.8x
  their per-unit cost now trade; the joint book already charges each
  trade its cost over the hold horizon, so a second, wider no-trade band
  mostly leaves the book stale between daily references.

Public samples are in-sample and prove nothing about the check's fresh
paths; the reasons above are the claim. Desk round
desk-sharpe-climb-20261217 (campaign sharpe-climb), made from head
aafda5b4c6c7b2895965ceee9ff869ad481bce4e.
