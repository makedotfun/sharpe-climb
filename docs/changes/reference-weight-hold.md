# Trust the forecast more, trade less often, keep the book filled

This change rebalances three existing knobs — reference weight, the hold horizon, and the gross-exposure bonus — without touching the model, the data, or any risk limit.

## What changes

| File | Constant | Before | After |
| --- | --- | ---: | ---: |
| `strategy/joint-book.js` | `REFERENCE` | 55 | 25 |
| `strategy/joint-book.js` | `HOLD` | 67 | 40 |
| `strategy/joint-book.js` | `GROSS_BONUS` | 4.1e-5 | 1.05e-4 |
| `strategy/execution.js` | `REF_CALM` | 0.57 | 0.45 |
| `strategy/execution.js` | `REF_STRESS` | 0.38 | 0.3 |
| `strategy/execution.js` | `HEAD_ANCHOR` | 0.2 | 0 |
| `strategy/index.js` | `OUTER_HEAD_W` | 0.3 | 0 |

## Why

- **Trust the forecast more.** The reference (equal-weight) book was being pulled in at three separate layers: the joint optimizer (`REFERENCE`), the execution blend in both calm and stress regimes (`REF_CALM`, `REF_STRESS`), and two head anchors (`HEAD_ANCHOR`, `OUTER_HEAD_W`). Lowering the first three and removing both anchors lets the forecast, rather than the reference book, decide where capital sits. The reference is reduced, not eliminated, in the joint and execution layers, so it still regularizes the book.
- **Trade less often.** `HOLD` is the horizon over which a trade has to earn its cost. Shortening it from 67 to 40 hours raises the per-hour cost a trade must clear, widening the no-trade band: marginal switches that only pay off over a long horizon no longer happen, so turnover and its costs fall.
- **Keep the book filled.** Raising `GROSS_BONUS` (4.1e-5 to 1.05e-4) strengthens the small reward for using the gross budget, counteracting the tendency of a stronger cost hurdle and a weaker reference pull to leave the book under-invested.

## Scope

Parameter values only, plus this note. No logic, model, data, README, or file deletions. All existing caps (per-name, sector, gross, net, and turnover limits) are unchanged and still bind.
