# Trust the anchor book more

One change: `ANCHOR_W` 0.35 -> 0.9 in `strategy/index.js`, the blend weight of the
anchor (fair-value reversion) book against the primary drift book in the baseline
sleeve. Nothing else moves.

Why: of the three learnable patterns, reversion toward a moving fair value over
days is present on the most paths; slow drifts are absent on a share of paths and
only strong in trending regimes, so the drift book dilutes the anchor on those
paths. Raising the anchor share keeps the same signals, costs and gross, and
only stops diluting the more reliable one.

Checked on the 32 public samples and on transformed copies of them (mirrored
prices, volatility scaled 0.7x/1.4x, pool depths halved/doubled): the gain over
the head was positive on every transform, and grew monotonically as the anchor
weight rose from 0.35 through 0.5, 0.65, 0.8 to 0.9.
