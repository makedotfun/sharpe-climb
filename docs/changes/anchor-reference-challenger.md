# Anchor sleeve alone, stronger reference, cheaper challenger

The baseline book blends the anchor sleeve (mean-reversion QP plus weekly
momentum) with the prim drift sleeve at 0.35/0.65. On the public samples the
anchor sleeve is the stronger of the two and the prim sleeve dilutes it, so
this change holds the anchor sleeve alone (`ANCHOR_W = 1.0`) and anchors the
execution layer on that same baseline book (`RAW_HEAD_W = 1.0`) instead of a
challenger blend.

In the joint book, the reference opinion is weighed more heavily against the
prefix forecast (`REFERENCE = 140`, up from 55) while the forecast's own risk
aversion is lowered (`AVERSION = 15`, down from 38), so the final book stays
closer to the reference where they agree and still moves where the forecast is
strong.

The challenger QP is made cheaper to move (`CHAL_GAMMA = 2`, down from 3.5)
with a higher base cost multiplier (`CM_BASE = 0.16`, up from 0.08), so it
takes larger positions only where the expected drift pays the trade.

Public-sample backtest (32 paths, paired test vs head): Sharpe 7.04 vs 6.70,
delta +0.341, rho 0.970, delta at 2x costs +0.457, mean gross 0.655,
turnover 0.0032 vs head 0.0030. Mirror and 12h-shift transforms of the samples
stay positive (mean delta +0.302 over base/mirror/shift12, minimum +0.259).
Deterministic; gross and invested-share floors pass.
