# Anchor/reference rebalance

Parameter rebalance found by split-half validation on the 32 public sample paths
(each step improved both halves; official backtest: candidate Sharpe 7.07 vs head
6.70, delta +0.373, turnover 0.95x, double-cost delta +0.437, gross 0.549):

- strategy/index.js: ANCHOR_W 0.35 -> 1.0 (the anchor sleeve carries the
  reference book; the prim sleeve was diluting it)
- strategy/challenger.js: CHAL_GAMMA 3.5 -> 2 (less risk aversion in the
  challenger QP)
- strategy/execution.js: BAND 1.4 -> 2.6 (wider no-trade band, fewer
  cost-only trades)
- strategy/joint-book.js: AVERSION 38 -> 52, REFERENCE 55 -> 100 (joint book
  stays closer to the reference with more risk aversion)
