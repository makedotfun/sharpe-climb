# Let the OU drift book move further from the head

The OU drift step anchors its book to the head book in the covariance metric
with HEAD_ANCHOR = 480, which keeps the final book close to the head and
leaves most of the OU signal unused. Halving that anchor to 220 lets the
anchored book take roughly twice the step toward the OU drift forecast while
staying inside the move limit.

Public-sample backtest (tools/backtest.mjs, 32 paths, head d58d40b):
candidate Sharpe 7.65 vs head 7.13, delta +0.523 (SE 0.110), book move
0.0847 of the 0.10 limit, delta at doubled costs +0.233, deterministic.
Neighbouring anchors behave monotonically (300: +0.293, move 0.048;
200: +0.644, move 0.098), so 220 keeps a safety margin under the move
limit on unseen paths.
