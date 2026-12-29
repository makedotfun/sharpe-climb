# A quieter book that stays invested: joint aversion, reference weight, dearer challenger trades, closer execution sync

Based on head `aafda5b`. Four constant changes:

- `strategy/joint-book.js`: `AVERSION` 38 -> 42 and `REFERENCE` 55 -> 75. The final mean-variance step shrinks the forecast-driven part of the book a little more and leans harder on the reference book.
- `strategy/challenger.js`: `CM_BASE` 0.08 -> 0.20. Challenger trades must clear a higher cost multiple, so it trades less and only where the edge pays for the trade.
- `strategy/execution.js`: `SYNC_GAMMA` 22.5 -> 12. The execution layer follows the reference book more closely between joint decisions, which keeps the held book's gross exposure up instead of letting it decay between decisions.

Evidence (tools/backtest.mjs, 32 public samples, paired against head): candidate Sharpe 6.93 vs head 6.70, delta +0.230 (SE 0.123), mean gross 0.582, invested 99.4% of scored hours, delta at double costs +0.289. On log-price-reflected samples delta is +0.189 at mean gross 0.586. Split halves of the public samples are all positive (even/odd +0.340/+0.097, first/second +0.204/+0.265), and leave-one-out delta stays in [+0.194, +0.295].
