# Interface fix: read hour.bars[SYMBOL].c

Previous entries read `hour[sym].close`, but the contract hour is
`{ t, bars: { SYMBOL: { t, o, h, l, c, o_depth, c_depth, filled } } }`.
That produced weights keyed `t`/`bars` at gross 0, so grading failed.
This version reads `hour.bars[sym].c` for the eight universe symbols and
returns grid weights for those symbols only. Logic otherwise unchanged:
volatility-scaled multi-horizon momentum, trend filter, inverse-vol
sizing, 24-bar rebalance step.
