# Partial anchor tilt, moderate drift forgetting, trade less

Revision after the first check: the full anchor tilt and 12x faster drift
forgetting did not reproduce on unseen paths, so both are shrunk to roughly
half strength while the mechanism-level changes are kept.

- Reference book tilts toward the anchor sleeve (ANCHOR_W 0.65, weekly
  momentum overlay halved to 0.1), blended moderately into the outer/raw
  references, with slightly higher anchor QP risk aversion (13.5) and a
  higher confidence floor.
- Drift phases forget old hours moderately faster (FADING 0.0005 -> 0.002),
  instead of the earlier 0.006.
- Anchor alpha shrinks the JITOSOL/SOL legs (x0.75): their drift estimates
  share pair-spread noise and the pair sleeve already trades the spread.
- Joint book trusts the reference more (REFERENCE 75), demands trades earn
  their cost sooner (HOLD 40), fills gross where it adds least risk
  (GROSS_BONUS 8e-5), and weights long-run variance more (LONG_RUN 0.9).
- Execution: wider band, less conservative sync, lower JITOSOL/SOL variance
  penalty, stressed fees marked up more, and the posterior pair tilt removed
  (the pair was counted three times across sleeves).

Public samples (32 paths, in-sample): Sharpe 7.212 vs head 6.700,
delta +0.512, double-cost delta +0.684, mean gross 0.591.
