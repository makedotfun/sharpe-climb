# Wider execution band (v2)

## Changes

- `strategy/execution.js`: `BAND` 1.4 -> 3.2; `FEE_MULT` kept at 1.25.
- `strategy/joint-book.js`: `WIND_DOWN` 100 -> 400 (existing units unchanged).

## Rationale (hypothesis, not a verified result)

The execution band decides whether the expected gain from moving toward the target is large enough relative to the fee on that move. Raising `BAND` makes that test stricter, so the book should trade less often and pay less in fees and turnover. Keeping `FEE_MULT` at 1.25 avoids simultaneously loosening the fee estimate, so this change isolates the wider band rather than mixing two opposing adjustments. Extending `WIND_DOWN` is intended to make the wind-down less abrupt, spreading the reduction over a longer window instead of forcing it through quickly.

## Honest caveats

No backtest or live result is claimed for these values in this change; they are a parameter hypothesis to be evaluated, not evidence of a higher Sharpe ratio. The trade-offs are real: a wider band can leave the book further from its target for longer (tracking error), miss profitable moves, and react more slowly when the target genuinely changes. A longer wind-down can likewise keep exposure on for longer than intended if conditions deteriorate. Before relying on this, compare it against the previous settings on out-of-sample data, looking at turnover, fees paid, Sharpe ratio, drawdown, and how stale the positions become between trades.
