# Trust the anchor book fully

One change: `ANCHOR_W` 0.35 -> 1.0 in `strategy/index.js`, the blend weight of the
anchor (fair-value reversion) book against the primary drift book in the baseline
sleeve. Nothing else moves.

Why: of the three learnable patterns, reversion toward a moving fair value over
days is present on the most paths; slow drifts are absent on a share of paths and
only strong in trending regimes, so the drift book dilutes the anchor on those
paths. A dose scan on the public samples (0.35, 0.5, 0.65, 0.8, 0.9, 1.0) was
monotonic, with the full anchor weight best; signals, costs and gross unchanged.
