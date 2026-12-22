# Robust shrinkage toward the head

Previous attempts on this PR optimised constants on the 32 public
samples; the gains did not reproduce on the desk's fresh paths.
This attempt reverses that approach: it shrinks back toward the
head and was selected on independently generated synthetic markets
(regime-switching volatility, fat tails, fair-value reversion, slow
drifts, JITOSOL/SOL spread reversion; pattern strength varied from
absent to strong, two seeds, 64 paths per scenario), not on the
public samples.

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.30 (the anchor sleeve
  carries slightly less, the primary drift sleeve slightly more),
  `MOM_DAMP` 0.55 -> 0.65 (momentum book changes more slowly,
  lower turnover). The wider QP cap and extra primary momentum of
  the previous attempt are reverted to the head values.
- `strategy/joint-book.js`: `AVERSION` 38 -> 46,
  `STRESS_AVERSION` 1.3 -> 1.15, `GROSS_BONUS` 4.1e-5 -> 5.5e-5
  (mean gross 0.551 on the public samples, above the 0.5 floor).

Structural overlays were also tested and rejected on the synthetic
markets: volatility scaling, weight EMA/banding, per-symbol caps,
drawdown cuts, adaptive sleeve weighting, and small reversal /
momentum / spread alpha blends all reduced the synthetic paired
delta, mostly through extra turnover.

Validation:
- Public samples (in-sample): paired delta +0.076, delta at 2x
  costs +0.044, gross 0.551, turnover 0.0029/h, rho 0.9982.
- Synthetic markets, seed A: mean paired delta +0.037 over five
  scenarios (base +0.029, weak +0.040, none -0.024, strong +0.119,
  high-vol +0.020). Seed B: mean +0.036. The neighbouring
  ANCHOR_W 0.25 setting scored higher on synthetic markets
  (+0.053/+0.045) but its 2x-cost delta on the public samples was
  ~0, so 0.30 was chosen for cost headroom.
