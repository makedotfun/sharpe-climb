# More risk aversion in the joint book and overlay, faster execution step

Three constant changes, one direction: the head was built on the first markets and
trades a little too aggressively for the second ones.

- `strategy/joint-book.js`: `AVERSION` 38 -> 45.6. The joint book prices hourly
  variance higher, so it holds a somewhat smaller, safer book.
- `strategy/overlay.js`: `LAMBDA` 32 -> 51.2. The overlay's penalty is stronger,
  so its tilts away from the reference book are smaller and cheaper.
- `strategy/execution.js`: `STEP_DAY` 0.94 -> 0.987. Execution moves almost all
  the way to its target each hour instead of lagging it by 6%.

On the 32 public samples (in-sample, proves nothing by itself): delta Sharpe
about +0.45 against the head, book move about 0.08, mean gross about 0.85,
turnover about 0.98x the head, and the gain survives doubled costs. The change
was positive on 26 of the 32 samples and in both halves of the sample set.
