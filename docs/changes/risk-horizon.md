# Match the trading horizon to the risk budget

The reference book tends to grow as it observes more bars. On the public samples,
the previous joint book averaged 0.335 gross in the first 84 scored hours and
0.669 in the last 84. Its cost amortization horizon grew with the prefix too,
so later signals could trigger trades on a smaller expected hourly gain.

This change gives the opening book more room and increases the risk penalty as
the reference positions mature. Over the same period the amortization horizon
falls from 78 to 26 hours. The wider no-trade band lets the optimizer keep
existing positions when trimming them would cost more than the expected benefit.
Both schedules stop changing one week before the end. The existing stress
adjustments and final wind-down still apply.

The first desk check measured mean gross of 0.4899, below the 0.50 floor.
At each decision the revised optimizer measures unused capacity against the
average gross of the held and reference books. It divides the variance penalty
by a factor ranging from 1 at full exposure to 1.5 when both books are flat.
This keeps trading costs in the decision and leaves the unit gross cap intact.
It can also increase exposure when signals are weak. There is no forced minimum
for an individual position or path.

The time schedule, forecasts and decision times are unchanged in this revision. Earlier exposure can hurt on paths where the
first signals are noisy, and a wider band can slow the response to a reversal.

## Public sample check

Compare against the parent strategy with
`node tools/backtest.mjs --head ../head/strategy` from the candidate checkout.
The 32 public paths contain 336 scored hours each. They cover the ramp but
not the final week of the full 504-hour evaluation. These paths informed the
choice of schedule, so the comparison is in-sample.
