# A last step towards the tides, sized by how restless the hours are

One more step behind everything the head does, `drift-tilt.js` included, in new files; `index.js` only calls it. Every symbol's
own return carries a drift that comes and goes over a day or two, a tide. The head follows it already. This step reads the same
three signs in another way, knows better what the next hour risks, and moves the finished book a little further.

**The tide.** The signs are the depth of the pool, the calm of the symbol (`calm.js`: a symbol whose candles are wider than usual
tends to sink against the others, a calm one tends to rise) and its past moves. The point about the moves: large ones carry next
to no tide, small ones do. So both readers heed a move less the larger it is.

- `tide-models.js` runs twelve models side by side, each with its own strength of the tide and its own shares for depth and calm,
  and counts them by what they have foretold on this path. The noise has fat tails: Student's t with four degrees.
- the fixed reader in `tide.js` has one set of weights and remembers moves for 14 hours; a large move fades away in it instead of
  being cut. It cannot notice a path without tides, the models can, so the tide is the mean of both.

**The risk.** Large moves of a symbol, and of the market, are followed by restless hours. `tide.js` lets both raise the variances
expected of the next hour and lets quiet hours lower them.

**The step.** `tide-step.js` earns the tide and pays for the trades, for the variance of the whole book, for the variance of
the departure and a price on every unit of distance. The answer before stays the centre. The aversion to the variance of the
whole book is high, since the steps before have each added a lean of their own: part of the gain is a book that carries less
risk in restless hours.

What was measured, against the head this was made from (ad468e5):

- the 32 samples: Sharpe 13.62 to 14.98, turnover 1.11 times, the book moved 0.090, +0.46 with costs doubled, +0.95 and +1.81
  on the two halves of the paths;
- 40 paths of a generator of my own, fitted to the samples, used for no choice: 10.67 to 11.97, turnover 1.07 times, moved 0.084,
  +0.69 with costs doubled;
- time: 0.68 ms an hour against 0.63 for the head, same machine, every path started afresh.

The gain is uneven: 18 paths of 32 get better, and those gain more than the others lose. The settings were chosen on the
samples, several dozen variants in all, so the gain there flatters the change.
