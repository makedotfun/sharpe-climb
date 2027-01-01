# One book for three readings of the drifts

`tide.js`, `own-drift.js` and `currents.js` read the same hidden drifts of the symbols and err in different ways. So far every
step follows one or two of them by itself. `joint-step.js` comes last and weighs one book against all three at once: the drifts
are 0.32 of the first, 0.3 of the second and 0.28 of its faster outlook, and 0.17 of the third; the covariance is the mean of
the first two, a trade has to earn its cost in 15.4 hours, and the returns implied by the answer before count for 0.17. The answer goes 0.75 of the way to that book. Only 0.27 of
the market's variance is counted: the steps before have paid for it already.

The price on the distance follows the square of the distance used so far on the path against its pace, so the mean distance
stays near 0.095 whether a path is full of drifts or poor in them.

`own-drift.js` now reads every hour once for `lean.js`, `both-drifts.js` and the new step together; before, two copies did the
same work. The answers of the old steps are the same.

Measured against the head this was made from (fd5c7d1), with the settings of this change:

- the 32 samples: Sharpe 16.70 to 17.85, turnover 1.02 times, the book moved 0.097, +0.28 with costs doubled; +1.03 and +1.28 on
  the two halves of the paths;
- 96 paths of a simple generator of my own, fitted to the samples by eye: 10.06 to 11.00, moved 0.086, +0.30 with costs doubled.
  They chose no setting, but were looked at more than once.

About 2,700 settings were tried on the samples, on this head and the one before, so the gain there flatters the change. Without
effect, and left out: another joint Kalman filter with fat tails, plans over several horizons, recent changes of the depths, and
a correlation between the own parts of SOL and JITOSOL.
