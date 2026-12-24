# More risk aversion in the joint book, recalibrated sleeves

The joint book was under-averse and re-decided too rarely, and the sleeves
were mis-shrunk in opposite directions. Joint AVERSION 38 -> 50 with
decisions every 6 hours instead of 12, LONG_RUN variance weight 0.75 -> 0.9,
drift-phase LASTING 0.75 -> 0.45, challenger CHAL_GAMMA 3.5 -> 2 and
CORR240_W 0.8 -> 0.6, primary PRIM_GAMMA 11.6 -> 18, and own-volatility
OWN_SPREAD 0.45 -> 0.6. Constants only.

Measured against the head: +0.068 Sharpe on the 32 public samples and
+0.019 on shifted/mirrored versions of them (384 markets), gross 0.506 and
0.525, turnover 0.92x and 0.93x of the head, still positive at twice the
trading costs on both sets. On three sets of 128 paths from a generator of
our own the gain was +0.097, +0.173 and +0.154.
