# Scale joint-book risk by forecast strength and history

Restore the reference weight to 55. The final optimizer now scales its
covariance penalty with the length of the observed history and the combined
forecast relative to each asset's own volatility. This limits how much
increasingly strong, overlapping forecasts can raise risk late in a path.
The multiplier stays between 0.5 and 2.5. Trade costs and decision times
are unchanged.

On 32 public paths against aafda5b, net Sharpe rose from 6.7001 to 7.0061
(+0.3060). The gain at double costs was +0.1118. Mean gross was 0.5256,
invested share 99.42%, and turnover 1.003 times baseline. Both runs agreed
and the local code gate passed.

These samples informed the design. The paired test did not pass (margin
0.3350, SE 0.1578, t = -0.184). The desk evaluates fresh paths.
