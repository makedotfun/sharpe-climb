# Trust the reference book more, trade small changes less

Three related calibration changes:

- `ANCHOR_W` 0.35 -> 0.65: the slower anchor sleeve carries more of the
  baseline book than the primary sleeve.
- `BAND` 1.4 -> 3.5: execution ignores target changes smaller than 3.5x the
  per-unit trading cost instead of 1.4x, so small repricings do not pay fees
  and price impact.
- `REFERENCE` 55 -> 80: the joint book stays closer to the reference book's
  implied returns relative to its own forecast.

The common idea is that the reference/anchor opinion is more reliable than
the faster forecast layers, and that small trades rarely earn their costs.
