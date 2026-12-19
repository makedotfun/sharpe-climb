# Cost-aware shrinkage and slower rebalancing

Hypothesis: the head trades a little too eagerly for the venue fee, slippage
and pool impact it pays, and shrinks its drift forecasts a little too little
once those costs are counted; trading less where pools are thin, shrinking
more, and leaning harder on the slow (336h) drift, keeping the JITOSOL-SOL spread
tilt only in the drift sleeve and removing the duplicate challenger tilt,
raises net Sharpe without changing the strategy's structure.

Constant-only changes, all round values, plus one sign gate on the
direction-persistence bonus (halved when it fights the previous book):

- execution: no-trade BAND 1.4 -> 2.8, STEP_DAY 0.88 -> 1.0, HEAD_ANCHOR
  0.2 -> 0.30, pair-tilt gate 1.75 -> 2.25, direction bonus 0.34e-4 ->
  0.50e-4 with the sign gate above.
- joint-book: AVERSION 38 -> 46, REFERENCE 55 -> 95.
- index: ANCHOR_W 0.35 -> 0.65, OUTER_HEAD_W 0.3 -> 0.35, L2_EXIT_MULT
  0.35 -> 0.7, 336h momentum weight 2 -> 3.
- challenger: SP_TILT 5 -> 0 (duplicate spread tilt removed; drift keeps
  its own), CM_BASE 0.08 -> 0.20, L2_EXIT_MULT 0.35 -> 0.7.
- drift: SP_TILT 1.2 -> 2.4. drift-phases: WEAK 0.65 -> 0.55,
  STRONG 1.35 -> 1.45.
- risk: SYM_DEPTH_BETA 2.5 -> 3.5, MKT_DEPTH_BETA 0.5 -> 1.0.

Public-sample backtest (32 paths, in-sample): delta Sharpe +0.569,
rho 0.986, delta at double costs +0.589, turnover 0.95x head, mean gross
0.556. Delta positive on both path halves, all four quarters, and rises as
the cost multiplier goes 0x -> 3x, consistent with a cost-saving change.
