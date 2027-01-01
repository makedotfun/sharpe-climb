# One more step, towards a book that knows both readings of the own drifts

The strategy reads the slow drift of every symbol's own part twice. `flow.js` learns on each path how strong the drifts are and
how much the depth of the pools tells of them; `own-drift.js` counts every hour by its variance and shortens wild surprises.
`tilt.js` trades the first reading and `lean.js` the second, each without the other. On the samples the two together do best: at
a move of 0.088 the step below gains 1.28 with both, at most 1.20 with the second alone and 0.89 with the first alone.

`strategy/both-drifts.js` takes that step behind everything else, at the end of `overlay.js`:

- the expected returns are both drifts, weighted by `CURRENT` and `OWN`, and, with the weight `TRUST`, the returns for which the
  finished answer would be the best book; the covariance is the one `overlay.js` measures;
- a price `AWAY` on every unit of distance from the answer keeps the book at the answer wherever the drifts say little, so the
  distance goes to the few positions that earn most for it. At the same move this does better than a step towards a book
  without such a price;
- the book trades from its own last weights, and the answer goes the share `LEAN` of the way to it.

On the 32 public samples against the head: gain 1.22, 0.84 at double costs, 1.07 times the head's turnover, the book moved
0.083. The step takes about 6% more time than the head. The settings were chosen on these samples, so the gain there flatters
the change; most settings around them gain between 1.1 and 1.3 at a move of 0.088.
