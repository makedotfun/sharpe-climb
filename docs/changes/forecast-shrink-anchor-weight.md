# Shrink the forecast, trust the anchor

This change shrinks the forecast fed to the joint optimizer, leans harder on the anchor head, and trades less often — without touching the model, the data, or any risk limit.

## What changes

| File | Constant | Before | After |
| --- | --- | ---: | ---: |
| `strategy/joint-book.js` | `FORECAST_W` | — (new) | 0.5 |
| `strategy/joint-book.js` | `AVERSION` | 38 | 20 |
| `strategy/joint-book.js` | `HOLD` | 67 | 110 |
| `strategy/index.js` | `ANCHOR_W` | 0.35 | 0.65 |
| `strategy/execution.js` | `BAND` | 1.4 | 3.5 |
| `strategy/drift-phases.js` | `NO_DRIFT` | 0.25 | 0.1 |

`FORECAST_W` is applied in the joint-book outlook: `mu` now uses `FORECAST_W * x` for the drift forecast instead of the raw forecast `x`.

## Why

- **Shrink the forecast.** Halving the drift forecast before it reaches the optimizer (`FORECAST_W = 0.5`) keeps noisy point forecasts from sizing positions on their own; the lower `AVERSION` (38 to 20) then lets the shrunk signal, rather than the risk penalty, set the scale of the book.
- **Trust the anchor.** Raising `ANCHOR_W` (0.35 to 0.65) gives the anchor head more say in the final book relative to the other heads.
- **Trade less often.** A longer `HOLD` (67 to 110) and a wider no-trade `BAND` (1.4 to 3.5) mean a switch has to clear a higher bar over a longer horizon, so marginal switches no longer happen and turnover costs fall.
- **Fewer no-drift paths.** Lowering `NO_DRIFT` (0.25 to 0.1) reduces the share of paths treated as having no drift.

## Scope

Parameter values only, plus this note and the one-line `FORECAST_W` application in the outlook `mu`. No model, data, README, or risk-limit changes. All existing caps (per-name, sector, gross, net, and turnover limits) are unchanged and still bind.
