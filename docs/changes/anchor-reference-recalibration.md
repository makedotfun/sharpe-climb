# Anchor reference recalibration

Trust the slow anchor sleeve, trade less often, and let the joint book fill
gross exposure closer to the reference book:

- `strategy/index.js`: `ANCHOR_W` 0.35 to 1.0, `ANCHOR_GAMMA` 12.2 to 18,
  `OUTER_HEAD_W` 0.3 to 0.5, `RAW_HEAD_W` 0.5 to 1.0.
- `strategy/execution.js`: execution `BAND` 1.4 to 3.0.
- `strategy/joint-book.js`: `AVERSION` 38 to 10, `REFERENCE` 55 to 120.

Public samples (32 paths, in-sample): candidate Sharpe 7.095 vs head 6.700,
delta 0.395, rho 0.978, mean gross 0.634, turnover 1.06x head, delta at
double costs 0.501, peek ic_hour 0.0035. The samples are in-sample; the
direction is a slower, less traded book with gross further above the floor.
