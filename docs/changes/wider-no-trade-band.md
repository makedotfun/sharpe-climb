# Widen the execution no-trade band to three times cost

The execution layer reprices the reference book every hour and trades toward
the target whenever a leg's gap exceeds `BAND` times that leg's estimated
trading cost. At the head's `BAND = 1.4`, many of those hourly adjustments
are small relative to the fee, slippage and price impact they pay: the
expected gain from closing a gap barely above cost is itself of the order
of the cost, while the trade pays the full cost with certainty.

This change widens the band to `BAND = 3.0` and changes nothing else. A leg
now only trades when its gap is at least three times its estimated cost, so
the book lets small misalignments ride and spends its turnover where the
gap clearly pays for the trade. The wider band also makes the book cheaper
to hold when costs rise, which is the regime where a cost-scaled band
should help most.

Public samples (tools/backtest.mjs, 32 paths, in-sample): candidate Sharpe
6.82 against the head's 6.70 (paired delta +0.115, SE 0.039, rho 0.9989),
mean gross 0.542 against 0.547, invested 99.4% of hours, turnover 0.985x
the head's, and the delta at double costs is +0.131, so the cost check
passes. Neighbouring widths behave the same way (2.6 and 3.6 both gain
about +0.10 in-sample), so the effect is the wider band, not the exact
number.
