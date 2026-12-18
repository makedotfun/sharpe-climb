# Anchor-led, cost-aware book

The baseline book now comes entirely from the anchor sleeve (ANCHOR_W 0.35 -> 1)
with stronger risk aversion in its QP (ANCHOR_GAMMA 12.2 -> 18), and the outer
blend leans a little more on that head book (OUTER_HEAD_W 0.3 -> 0.45).
Execution trades less eagerly (BAND 1.4 -> 2.8), the joint book holds closer
to its reference (REFERENCE 55 -> 120) over a shorter cost-recovery horizon
(HOLD 67 -> 45), and the challenger prices trading costs higher
(CM_BASE 0.08 -> 0.16), penalises diagonal variance less
(DIAG_BETA 2.3 -> 1.5) and uses a narrower adaptive band
(BAND_BASE 0.024 -> 0.012). The drift-phase posterior weights the strong
phase more heavily (STRONG 1.35 -> 2.05), so hours that fit a strong drift
regime inform the drift estimate more than weak-phase hours dilute it.

On the 32 public sample paths (in-sample): Sharpe 7.25 vs head 6.70,
delta +0.551 (SE 0.120), delta at double cost +0.684, turnover 0.881x head,
mean gross 0.537. Delta was positive in both sample halves (+0.46/+0.66),
all four path folds and all four sample quarters, and stayed above the
0.335 margin under +/-15-20% perturbations of every changed parameter.
