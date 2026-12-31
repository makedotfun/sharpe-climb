# Anchor sleeve only, wider trade band, shorter cost horizon, wider drift phases

The head blends its anchor book with the primary drift sleeve (35/65) before
the challenger and joint-book layers. This change lets the anchor book carry
the whole reference (ANCHOR_W 1.0, ANCHOR_GAMMA 18), widens the execution
trade band (BAND 1.4 -> 2.2) so small repricings do not pay venue fees, lowers
the challenger gamma (3.5 -> 2.2), and trusts the reference book more in the
joint problem (REFERENCE 55 -> 120).

On top of that, trades must earn their cost over a shorter horizon
(HOLD 67 -> 45 hours) with a slightly larger gross bonus (4.1e-5 -> 6e-5) and
higher joint risk aversion (38 -> 50), so the book trades less and only where
the forecast pays quickly. The drift-phase model separates its weak and strong
phases further (0.65/1.35 -> 0.5/1.5), fades old hours faster
(FADING 0.0005 -> 0.001), and gives stressed hours no drift credit
(IN_STRESS 0.2 -> 0); the trend-level variance lift is no longer carried
forward (LASTING_LIFT 0.75 -> 0). The posterior drift estimate keeps older
hours longer (age weight exp(-0.001*age) instead of exp(-0.002*age)), the
JITOSOL/SOL pair move is averaged over 50 hours instead of 100, and the outer
reference blend weights the head book 0.6 instead of 0.3.

Public samples (32 paths, in-sample): Sharpe 7.16 vs head 6.70, delta 0.455,
SE 0.121, margin 0.335, mean gross 0.517, turnover 0.85x head, delta at
double costs 0.583. Positive and balanced on both 16-path halves
(0.458 / 0.453).
