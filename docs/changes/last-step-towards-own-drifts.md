# Let the finished book lean further towards the own drifts, and make the strategy faster

`flow.js`, `ou-drift.js` and `overlay.js` brought in the slow drift of every symbol's own part. This change reads the same
drift once more, in another way, and takes one more step towards it, behind everything the head does. The step is called at
the end of `overlay.js` and needs nothing from there but the answer.

`own-drift.js` is a Kalman filter over the closed hours with the variances of `volatility.js`. A wild hour moves the estimate
less than a calm one, and a surprise beyond two deviations says no more than one of two. The spread of the drifts lies
halfway between the path's present level of volatility and the symbol's usual one: on the samples the drifts grow about
with the square root of the volatility, not in step with it. The depth of the pool, the jumps that all pools make at once
taken out, tells its part of the drift; the filter reads the rest.

`lean.js` finds the weights that earn the drifts and pay for the trades (a trade has 15 hours to earn its cost), for the risk
of the whole book, for the risk of the distance to the answer so far and a price on every unit of that distance. So the
answer of the steps before stays the centre, and a position that carries risk without a drift behind it shrinks a little.
The price rises with the distance used so far, which keeps paths with many strong drifts from moving much further than the
others.

**Time.** A run of 256 paths has 1,100 seconds, and the head already takes most of them on a slow machine. So the change
gives back more time than it takes:

- `descent.js` solves the problems of `overlay.js` and of `lean.js`: every symbol goes straight to its best point, the median of
  the kinks and the peaks between them, and a warm start stops when nothing moves any more;
- `drift-phases.js` reads the hours once for both fading rates instead of once for each, and settles the phases in four rounds
  instead of six;
- `volatility.js` refits with one round instead of two, since it starts from the last fit, takes the daily profile from a table,
  and can carry the variances on by an hour without a new fit.

In the house's runner, the same paths and the same machine: 1.29 ms an hour, against 1.9 for the head.

What was measured, against the head this was made from (c231bbd):

- the 32 samples: Sharpe 8.21 to 9.97, turnover 0.97 times, the book moved 0.084, +1.68 with costs doubled;
- 64 paths of a generator of my own, fitted to the samples' volatility, drifts and depths, with seeds not used before: 6.74
  to 9.57, turnover 1.05 times, moved 0.091, +2.45 with costs doubled;
- the faster `drift-phases.js` with six rounds gives the head's answers to the last digit; the single round in
  `volatility.js` alone moves the head's book by 0.011 and changes its Sharpe ratio by -0.01.

The settings were chosen on these samples and on that generator, so the gain there flatters the change.
