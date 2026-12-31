# Lower the reference weight, shrink the forecast

This change lowers the weight the joint optimizer puts on the reference book, shrinks the forecast fed to it, and retunes the surrounding variance terms (scaled to 70% of the original step, with the cadence unchanged) — without touching the model, the data, or any risk limit.

## What changes

| File | Constant | Before | After |
| --- | --- | ---: | ---: |
| `strategy/joint-book.js` | `REFERENCE` | 55 | 41 |
| `strategy/joint-book.js` | `FORECAST_W` | — (new) | 0.86 |
| `strategy/joint-book.js` | `EVERY` | 12 | 12 |
| `strategy/joint-book.js` | `HOLD` | 67 | 76 |
| `strategy/joint-book.js` | `OWN_VARIANCE` | 1.38 | 1.53 |
| strategy/joint-book.js | GROSS_BONUS | 4.1e-5 | 5.8e-5 |
| `strategy/drift-phases.js` | `NO_DRIFT` | 0.25 | 0.32 |

`FORECAST_W` is applied in the joint-book outlook: `mu` uses `FORECAST_W * x` for the drift forecast instead of the raw forecast `x`.

## Why

- **Lower the reference weight.** Cutting `REFERENCE` (55 to 41) reduces the pull of the reference book's implied returns in the optimizer's objective, so the book is sized more by the forecast and the risk terms and less by staying close to the reference.
- **Shrink the forecast.** Scaling the drift forecast by `FORECAST_W = 0.86` before it reaches the optimizer keeps noisy point forecasts from sizing positions on their own.
- **Hold a little longer, cadence unchanged.** `EVERY` stays at 12, while a longer `HOLD` (67 to 76) lengthens each position's intended horizon.
- **Charge more for own variance.** Raising `OWN_VARIANCE` (1.38 to 1.53) increases the diagonal variance charged to each name, damping concentrated single-name sizing.
- **More no-drift paths.** Raising `NO_DRIFT` (0.25 to 0.32) increases the share of paths treated as having no drift.

## Scope

Parameter values only, plus this note and the one-line `FORECAST_W` application in the outlook `mu`. No model, data, README, or risk-limit changes. All existing caps (per-name, sector, gross, net, and turnover limits) are unchanged and still bind.
