# Let the lean step lean further, and pay more for the risk of the whole book

The lean step at the end of `overlay.js` was measured and set against a book that did not yet
carry the tilt rebalance or the tighter OU anchor: its dose was chosen for a thinner stack
than the one it now sits behind. On the full stack the price it asks for distance from the
answer before it (`RATE`) is too high, and the aversion it charges for the variance of the
whole book (`WHOLE`) too low: the book it is handed already leans towards the drifts, so the
last step should be allowed to travel further, but only into weights whose whole-book risk
is paid for.

Two constants in `strategy/lean.js` change, nothing else:

- `RATE` 0.0065 → 0.003575: the hourly return asked of a unit of distance from the answer
  before, per unit of the mean distance used so far, falls to 55% of what it was.
- `WHOLE` 40 → 70: the aversion to the variance of an hour of the whole book rises, so
  positions that carry risk without a drift behind them shrink harder while the step travels.

What was measured, against the head this was made from:

- the 32 samples: Sharpe 10.67 to 11.92, the book moved 0.085, gross 0.87 to 0.82,
  turnover 0.96 times, +0.95 with costs doubled; both halves of the samples gain
  (+1.55 and +0.93);
- the same samples mirrored and time-shifted six ways: the gain is positive in all six
  (mean +0.76, smallest +0.02 in the mirrored set, where the pool depths are not mirrored
  and the depth part of every drift reads backwards), and the book never moves more
  than 0.088;
- 128 paths of a rough generator fitted to the samples' drifts and depths: 8.13 to 8.90,
  moved 0.079, +0.32 with costs doubled. On a weak-drift family of the same generator,
  where the head itself scores about zero, the change loses 0.11: the gain depends on
  the drifts being there to lean towards.

The settings were chosen on these samples and on that generator, so the gain there
flatters the change. Neighbouring settings (RATE at 50–60% of the head's, WHOLE 55–75)
gain similarly on the samples, which is why this dose, and not the largest sample gain,
was picked: it keeps the move below 0.09 in every set measured.
