# Anchor tilt, cost aversion, faster drift fading

Overweights the anchor sleeve against prim (ANCHOR_W 1.8, ANCHOR_GAMMA 18, CHAL_GAMMA 1.75, OUTER_HEAD_W 0.45), widens the execution deadband and challenger cost aversion (BAND 2.8, CM_BASE 0.16, CM_ADAP 0), and fades old hours faster in the drift posterior (FADING 0.005, NO_DRIFT 0, TRUST 0.05, NU_COEF 0.02). Public samples: Sharpe 7.166 vs head 6.700 (delta +0.466), gross 0.556, turnover 1.01x head.
