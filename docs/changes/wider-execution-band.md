# Wider execution band, stronger reference anchor, safer gross floor

The head already trades through several cost-aware layers, but its hourly
execution layer still reprices small deltas: the no-trade band is only
1.4x the per-symbol cost estimate, and the final book keeps just a 0.2
anchor to the daily reference. Small hourly deltas rarely earn back a
25bps venue fee plus impact, so this change:

- widens the execution no-trade band from 1.4x to 2.8x estimated cost;
- raises the reference anchor in the executed book from 0.2 to 0.35;
- raises the joint book's reference weight (55 to 80), keeping the final
  book closer to the daily reference opinion;
- raises the gross bonus slightly (4.1e-5 to 5.5e-5) so mean gross keeps
  a safer margin above the 0.5 exposure floor.

Public samples (32 paths, tools/backtest.mjs vs head): Sharpe 6.82 vs
6.70 (delta +0.12, rho 0.996), mean gross 0.577 vs 0.547, turnover
0.00301 vs 0.00297 per hour, cost per path 0.00644 vs 0.00638,
double-cost delta +0.14. Both 16-path halves show a positive delta.
