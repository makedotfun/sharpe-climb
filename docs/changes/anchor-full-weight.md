# Full anchor weight

Two constant changes in strategy/index.js:

- ANCHOR_W 0.35 -> 1.0: use the daily anchor book at full weight instead of blending it down.
- RAW_HEAD_W 0.5 -> 1.0: keep the raw head book at full weight in the outer blend.

Local paired backtest on the 32 public sample paths: candidate Sharpe 6.88 vs head 6.70, mean gross 0.571, invested 99.4%, floors pass. In-sample only; the desk check decides.
