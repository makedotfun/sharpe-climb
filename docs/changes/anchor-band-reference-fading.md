# Trust the anchor sleeve and the reference book more; trade small moves less; forget old drift faster

Four small, one-directional recalibrations, no new machinery:

- **Anchor share (`strategy/index.js`).** The baseline book blends the anchor
  sleeve (market-demeaned, depth-weighted, Student-t robust drift) with the
  primary drift sleeve 35/65. The anchor is the steadier estimator, so the
  blend becomes 80/20.
- **Trade band (`strategy/execution.js`).** The execution layer only trades a
  leg when the target move exceeds `BAND` times its per-unit cost. At 1.4 it
  pays fees and impact for repricing noise; the band widens to 3.5, so small
  moves are held instead of traded. Turnover falls and the gain grows at
  double costs, as a cost saving should.
- **Reference weight (`strategy/joint-book.js`).** The joint book weighs the
  reference book's implied returns against its own whole-prefix forecast at
  `REFERENCE = 55` against an aversion of 38. Raising it to 100 keeps the
  result closer to the reference sleeves, which carry the drift estimates the
  forecast re-derives with more estimation error.
- **Drift phases (`strategy/drift-phases.js`).** Old hours are discounted
  faster (`FADING` 0.0005 to 0.003 per hour: regimes and drifts turn over, so
  a week-old hour says less about today's drift), and the weak/strong phase
  strengths spread wider around one (0.65/1.35 to 0.5/1.5), so the phase
  posterior can actually separate a trending stretch from a quiet one.

Public samples (tools/backtest.mjs, 32 paths, in-sample): candidate Sharpe
about 7.08 against the head's 6.70, a gain of about 0.38 against a margin of
about 0.34, about 0.45 at double costs, turnover about 0.93x the head's,
mean gross about 0.54, invested about 99%, deterministic, and positive on
both 16-path halves (about +0.42 / +0.35). Each leg of the change is
positive on its own on the samples and the neighbourhood of each constant
behaves the same way, which is the part that should carry to unseen paths.
