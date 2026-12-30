# Anchor weight, QP cap and primary momentum share

Three constants in `strategy/index.js`:

- `ANCHOR_W` 0.35 → 0.65: the anchor sleeve carries more of the reference
  book. The anchor (posterior/drift-aware) sleeve was being diluted by the
  primary sleeve; raising its share improved the paired delta monotonically
  across 0.2/0.35/0.5/0.65/0.8 in the public samples.
- `QP_CAP` 1.0 → 1.4: lets the daily QP books express stronger views before
  the final gross normalisation, instead of clipping them at the cap.
- `PRIM_MOM` 0.06 → 0.15: the primary sleeve blends in more of the damped
  weekly momentum book, aligning it with the slow drifts the anchor sleeve
  already follows.

In-sample (32 public paths, paired against the previous head): Sharpe
6.70 → 6.91, Δ̂ +0.215 (SE 0.064, ρ 0.9975), Δ̂ at 2x costs +0.212,
turnover 1.015x head, mean gross 0.559. Split-half deltas were +0.151 and
+0.290. These are in-sample numbers and prove nothing about the check's
fresh paths.
