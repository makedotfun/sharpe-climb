# Using later closed bars to refine past drift estimates

When an estimate of the drift changes, so do the past residuals and the
conditional variances they imply. A drift estimate that leaves large shocks
right before quiet spells is less plausible. At each decision I work
backwards from the last closed bar. I accumulate a bounded variance score
from returns and ranges and feed its derivative into the location estimate.
The accumulator starts at zero on each decision. The phase model still
receives the blocks in chronological order.

The portfolio combines the revised signal with the existing reference
portfolio. It scales down drift forecasts in stress and adjusts the cost
horizon using each asset's residual variance. Higher average trading costs
raise the risk penalty. The extra market penalty discourages taking a large
common exposure on correlated estimates.

## Public sample

I ran `node tools/backtest.mjs --head ../head/strategy` against a separate
checkout of `aafda5b`. On 32 public paths the candidate scored 6.976 and
the head scored 6.700. The paired gain was 0.276 with a standard error of
0.109 and a required margin of 0.335. The gain remained 0.249 with double
costs. Mean gross exposure was 0.544 and the strategy was invested 99.4%
of the time.

These are in-sample results used during development. They clear the
exposure floors and fall short of the paired margin on this sample.
The fresh-path result is unknown.
