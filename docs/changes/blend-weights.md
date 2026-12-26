# Blend weights

Tune the blend weights in `strategy/index.js` to raise the Sharpe ratio:

- `ANCHOR_W`: 0.35 -> 0.50
- `PRIM_MOM`: 0.06 -> 0.15
- `OUTER_HEAD_W`: 0.30 -> 0.45

Increasing the anchor and outer-head weights and giving the primary momentum signal a larger share improves the blend. Local backtest score improved from 6.70 to 6.80.



