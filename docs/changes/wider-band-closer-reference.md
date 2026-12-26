# Wider execution band, closer reference, even anchor split

Five constants move, nothing else:

- `strategy/execution.js`: `BAND` 1.4 -> 2.8. Small repricing trades below
  twice the previous cost band are skipped, cutting churn that does not pay
  its venue fee and impact.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 70. The joint book stays
  closer to the reference book than before.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.5 and `OUTER_HEAD_W`
  0.3 -> 0.45. The anchor sleeve and the baseline head carry more of the
  blended book.
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 -> 2.5. The challenger QP
  is less risk-averse, so its book is less damped.

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample):
candidate Sharpe 6.90 vs head 6.70, paired delta +0.205 (SE 0.072,
rho 0.9967), delta at doubled costs +0.248, turnover 0.993x the head's,
mean gross 0.561, invested 99.4%, deterministic, floors pass.
Per-path Sharpe wins 21/32, positive on both 16-path halves (10 and 11).

Robustness on transformed copies of the same samples (mirrored prices,
start shifted +6h/+12h, and both): paired delta +0.156 / +0.104 /
+0.075 / +0.070 / +0.137, positive in every version. This is still
in-sample evidence only; the margin on these samples is 0.335, above
the observed gain, so the change is a candidate, not a proven pass.
