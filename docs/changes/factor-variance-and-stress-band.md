# Drop the factor-variance shrink, widen the no-trade band under stress

Two changes in `strategy/execution.js`, both removing double-counted
risk/cost between the execution layer and the joint book behind it:

1. `factorVariance` is set to 0 instead of `0.7 * gamma * f.mv ** 2`.
   The joint book already prices factor risk in its mean-variance
   weights, so shrinking the execution signal by the same factor
   variance again double-counts it and biases trades away from the
   book's target.
2. The no-trade band widens with market stress:
   `BAND * (1 + 3 * f.stress) * costs[i]` instead of `BAND * costs[i]`.
   When stress is high, small rebalancing trades pay full costs for
   noise-level deltas; a wider band skips them and only trades moves
   that clear the higher bar.

Local split check (train/val halves of the public data): Sharpe delta
+0.17 / +0.25, turnover unchanged, passes at 2x costs.
