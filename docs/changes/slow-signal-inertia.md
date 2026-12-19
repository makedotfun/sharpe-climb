# Slow-signal inertia: trade less on hourly noise

One theme in three places, all of them "trust the slow book more, churn less
on the hourly reprice":

- `strategy/execution.js`: the hourly no-trade band widens from
  `1.4 * cost` to `3.6 * cost`. The old band was a few tenths of a percent of
  weight on the Raydium pools — far inside the daily challenger band — so the
  hourly repricing paid fees and impact chasing target moves that are mostly
  estimation noise. A trade now has to clear a cost-scaled hurdle roughly
  2.6x larger before it is worth paying for.
- `strategy/joint-book.js`: the joint book's reference aversion rises
  55 -> 75, keeping the final book closer to the daily reference portfolio
  and further from hour-to-hour posterior wobble.
- `strategy/index.js`: the slow anchor (fair-value) sleeve's share of the
  daily reference rises 0.35 -> 0.45 against the faster drift sleeve.

Nothing else changes: same signals, same risk model, same gross target.
Turnover falls, so the gain should grow, not shrink, when costs are doubled.
