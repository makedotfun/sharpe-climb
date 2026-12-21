# Trust the anchor/reference book more, size it by its own risk

One idea in several constants: the anchor sleeve and the reference book it
feeds are systematically underweighted against the other sleeves, and the
execution layer both shrinks that book too hard and churns it too much.

- `index.js` ANCHOR_W 0.35 -> 1.0: the reference blend is the anchor sleeve
  alone (causal drift estimate with depth-weighted, fat-tailed shrinkage);
  the primary sleeve only dilutes it. RAW_HEAD_W 0.5 -> 0.7 likewise keeps
  the execution layer's raw anchor closer to the head book.
- `joint-book.js` REFERENCE 55 -> 100: in the joint mean-variance problem
  the reference book's implied returns carry more weight against the
  prefix forecast. AVERSION 38 -> 60 and WIND_DOWN 100 -> 200: the joint
  book was taking more variance, later into the window, than its edge
  pays for.
- `execution.js` SYNC_GAMMA 22.5 -> 12 and REF_CALM 0.57 -> 0.64: in calm
  (synchronised) hours the repricing shrank the reference book too far
  toward the posterior mean; less shrinkage, more reference weight.
  BAND 1.4 -> 3.5: target changes below 3.5x the per-symbol cost are not
  traded, cutting turnover and cost drag.
- `challenger.js` ANC_LAMBDA 2.0 -> 3.5: the challenger QP anchors harder
  to the head book it is meant to improve, not replace.

Evidence (32 public samples, paired against the head through
tools/backtest.mjs): Sharpe 7.18 against 6.70, delta +0.485 (SE 0.192,
rho 0.973), delta at 2x costs +0.587, turnover 0.93x, mean gross 0.557,
peek ic_hour 0.008, floors pass. The same samples mirrored (every log
return negated) give delta +0.439; both halves of each set are positive
(+0.32 to +0.53); the samples with log returns scaled by 0.75 and 1.3
give delta +0.306. Each lever was scanned around the chosen value and
the gain is a plateau, not a spike: ANCHOR_W 0.85-1.0, SYNC_GAMMA 11-13,
REF_CALM 0.62-0.65 and AVERSION 55-70 all keep most of it, while the
scaled-return set is what stops REF_CALM going higher. These are
in-sample numbers on public paths; the claim is only that the direction
is consistent across the samples, their mirror, both halves, and a
volatility rescaling.
