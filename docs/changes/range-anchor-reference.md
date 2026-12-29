# Trust the bar range more, anchor and reference closer

Five related recalibrations, all in the direction of reading each hour's
variance from its range more heavily and staying closer to the slow books:

- `strategy/volatility.js`: `RANGE_MEAN` 0.5566 -> 0.4. The Rogers-Satchell
  range term carries more weight in the hourly variance estimate, so wide
  bars shrink positions sooner.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.65. The anchor sleeve (slow
  drift, depth-aware) carries more of the baseline book.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 82.5. The joint book stays
  closer to the reference book, less churn.
- `strategy/challenger.js`: `DIAG_BETA` 2.3 -> 1.53333. Less diagonal
  inflation in the stress-beta covariance.
- `strategy/drift.js`: `S0_COEF` 0.048 -> 0.072. A wider scale floor in the
  drift confidence denominator, so drift signals are trusted a little less
  at the margin.

Public-sample backtest (tools/backtest.mjs, 32 paths, against head
aafda5b): delta +0.196, SE 0.102, return correlation 0.9916, mean gross
0.553 (floor 0.5), turnover ratio 0.957, double-cost delta +0.251.
Deterministic. The same delta stays positive when the samples are
perturbed (symbol identities permuted, returns scaled 0.7x/1.4x, pool
depths halved/doubled): +0.197/+0.132/+0.481/+0.121/+0.250/+0.011.
