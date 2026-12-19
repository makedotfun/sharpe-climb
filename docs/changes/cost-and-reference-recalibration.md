# Cost and reference recalibration

Five constants move, nothing else:

- `strategy/challenger.js`: `CM_BASE` 0.08 -> 0.2 (the challenger QP prices trades closer to their true cost).
- `strategy/joint-book.js`: `REFERENCE` 55 -> 90 and `AVERSION` 38 -> 25 (the joint book leans harder on the
  reference book's implied returns and less on its own forecast variance).
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.55 (the anchor sleeve carries more of the baseline blend).
- `strategy/execution.js`: `BAND` 1.4 -> 2.0 (a wider no-trade band in execution).

Evidence. On the 32 public samples (`tools/backtest.mjs` against the head): Sharpe 6.98 against 6.70,
delta +0.277 (SE 0.111), delta at double costs +0.361, turnover 1.00x the head's, mean gross 0.587,
peek ic_hour 0.006. The same samples under eight transforms (start shifted +6/+12/+18 hours, returns
mirrored, mirrored and shifted, log returns scaled 0.75x and 1.3x; 256 paths pooled) give delta +0.218
(SE 0.038), positive on every transform (+0.15 to +0.28) and on both 16-path halves of the samples
(+0.24 / +0.32), delta at double costs +0.300. Two further transforms not used while choosing the
constants (pool depths halved and doubled) give delta +0.184 and +0.182. Neighbouring values of every
constant moved here also gain, so the change sits on a plateau rather than a spike.
