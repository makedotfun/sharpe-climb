# Trust the anchor drift, forget stale hours faster, trade less

- Reference book is the anchor sleeve alone (ANCHOR_W 1.0, no weekly-momentum
  overlay), blended more heavily into the outer/raw references, with a higher
  anchor QP risk aversion and a higher confidence floor.
- Drift phases forget old hours faster (FADING 0.0005 -> 0.006, information
  half-life about five days), matching drifts that persist for weeks, not months.
- Anchor alpha shrinks the JITOSOL/SOL legs (x0.75): their drift estimates
  share pair-spread noise and the pair sleeve already trades the spread.
- Joint book trusts the reference more (REFERENCE 75), demands trades earn
  their cost sooner (HOLD 40), fills gross where it adds least risk
  (GROSS_BONUS 8e-5), and weights long-run variance more (LONG_RUN 0.9).
- Execution: wider band, less conservative sync, lower JITOSOL/SOL variance
  penalty, stressed fees marked up more, and the posterior pair tilt removed
  (the pair was counted three times across sleeves).
