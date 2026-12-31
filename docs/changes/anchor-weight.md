# Raise the anchor sleeve weight

ANCHOR_W 0.35 -> 0.65 in strategy/index.js. The anchor book is the
slow, cost-aware sleeve; at 0.35 the combined book underweights it
relative to the primary book. On the 32 public sample paths this
raises Sharpe from 6.70 to 6.82 (paired delta +0.118, turnover
1.013x the head, delta at double costs +0.118, mean gross 0.556).
The gain is monotone in the weight over 0.35..1.0 on the samples;
0.65 is a moderate step rather than the sample optimum.
