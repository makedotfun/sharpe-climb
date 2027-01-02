# Let the last two steps finish their move

The finished book passes through two late steps that each hold it back: `joint-step.js` goes 0.75 of the way to the
book its three drift readings agree on, at a mean distance pace of 0.0955, and `reconcile.js` then re-prices the
distance from the reference book at a whole-book aversion of 135 and a distance rate of 0.00157. On the second
markets those settings leave part of the agreed move unmade: the book ends smaller and later than the readings ask
for, and pays for distance it never uses.

This change lets both steps finish more of the move, and makes the final book more averse to variance while it does
so: in `joint-step.js`, `PACE` 0.0955 to 0.125 and `LEAN` 0.75 to 0.88; in `reconcile.js`, `WHOLE` 135 to 185 and
`RATE` 0.00157 to 0.0011. Nothing else changes.

Measured against the head this was made from (7f07327), with the settings of this change, on the 32 public samples
through `tools/backtest.mjs`: Sharpe 20.13 to 20.78 (Δ̂ +0.653, SE 0.133), the book moved 0.084, +0.268 with costs
doubled, turnover 0.94 times the head's, mean gross 0.672, invested 100%. The two halves of the paths give +0.77
and +0.54. Each of the four settings was moved on its own first and the gain was monotone in the direction taken
across the neighbourhood tried; about 200 settings were tried on the samples in all, so the gain there flatters
the change, and the samples' margin (1.007, from a head Sharpe of 20.13 in-sample) is not cleared in-sample.
