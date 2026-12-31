# Trust the reference book more, charge the fill step's noise, trade small moves less

Eight constant changes in three files, all in one direction: the stack's
already-validated opinions (the anchor sleeve, the baseline sleeves, the
reference book) carry more weight against the noisier hourly repricing, the
unhedgeable part of the fill step is charged more variance, and small
repricings that cannot pay their trading cost are skipped.

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.5 (the anchor sleeve takes an
  even share of the baseline book instead of a third), `OUTER_HEAD_W`
  0.3 -> 0.4 and `RAW_HEAD_W` 0.5 -> 0.7 (both blends that form the
  reference book lean further toward the baseline sleeves and away from
  the challenger).
- `strategy/joint-book.js`: `REFERENCE` 55 -> 70 (the reference book's
  implied returns weigh more against the joint forecast), `FILL_NOISE`
  11/72 -> 0.3 (trades fill after an hour's first five-minute step, whose
  own-symbol noise no other symbol can hedge; charging it roughly twice
  the head's share shrinks the book where that noise dominates and cuts
  turnover).
- `strategy/execution.js`: `BAND` 1.4 -> 3.2 (a repricing smaller than
  3.2x its trading cost is not traded), `JS_MULT` 1.35 -> 1 (JITOSOL and
  SOL are no longer charged extra variance in the execution layer; the
  joint book already settles their shared shocks), `STEP_DAY` 0.88 -> 1
  (when a trade does clear the wider band, take the full step to the
  target instead of leaving a residual to pay for again next repricing).

No signal, estimator or solver changes; every forecast and risk model is
the head's, so the book stays tightly correlated with the head.

Public samples (`tools/backtest.mjs`, 32 paths, in-sample): candidate
Sharpe 6.97 vs head 6.70, paired delta +0.268, mean gross 0.544 (head
0.547, clear of the 0.5 floor), turnover 0.95x the head, delta at double
costs +0.315, peek ic_hour 0.006, deterministic. The same delta is
positive on mirrored samples (+0.311) and on samples started 72h and
144h later (+0.118 / +0.005, and +0.151 / +0.018 mirrored), which is the
robustness check the trend-level change note used. In-sample figures
prove nothing about the check's fresh paths; the direction of each
change is the argument.
