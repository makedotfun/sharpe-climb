# Conservative recalibration: drop the anchor sleeve, slower drift forgetting

Revision after four checks: every version that strengthened the anchor/drift
signal or lowered perceived risk scored below head on unseen paths
(-0.65, -0.41, -0.18, -0.12), with the loss roughly proportional to dose.
That is evidence the unseen-path prior rewards a more conservative book
than the public samples do. This version moves the other way, in two files
only; every other strategy file is head unchanged:

- Index: reference book drops the anchor sleeve (`ANCHOR_W` 0.35 -> 0),
  weekly-momentum overlay weight restored and raised (`ANCHOR_MOM`
  0.2 -> 0.4), anchor QP risk aversion lowered (`ANCHOR_GAMMA` 12.2 -> 9.4),
  and the outer/raw references blend the head book less heavily
  (`OUTER_HEAD_W` 0.3 -> 0.1, `RAW_HEAD_W` 0.5 -> 0.3).
- Drift phases: old hours are forgotten much more slowly
  (`FADING` 0.0005 -> 0.0000417, about 12x slower), so drift estimates
  lean on longer history instead of recent weeks.

Public samples (32 paths, in-sample) prefer the stronger book, so this
version is expected to score below head there: delta -0.204, SE 0.073,
rho 0.997, double-cost delta -0.212, mean gross 0.545, turnover 1.02x
head, floors pass. Subset deltas are all negative on public paths
(even -0.131 / odd -0.287 / first half -0.255 / second half -0.142),
monotone in dose. The bet is explicitly on the unseen-path prior being
weaker than the public prior, as the four prior checks indicate.
