# Trust the challenger sleeve more in the reference ensemble

## Motivation

The daily reference book blends the baseline sleeve (anchor + primary
drift QP books) with the challenger QP book at `OUTER_HEAD_W = 0.3`
baseline / 0.7 challenger. The challenger is the sleeve that prices
stress covariance, the pair hedge and adaptive deadband jointly, so it
is the more complete of the two opinions; the baseline mainly adds a
slower, more stable anchor. Shifting the ensemble weight toward the
challenger (0.15 / 0.8) is a structural reweighting of two existing
opinions, not a new signal and not a fit to any single sample: the
response is smooth in the weight and the book stays correlated above
0.999 with the head.

A previous change that tuned six constants on the public samples
gained +0.32 there and lost on fresh paths, so this change was
selected for consistency across independent checks rather than for
the size of its public-sample gain: public split halves, doubled
costs, and two independently generated synthetic market sets with
different pattern strengths all move the same way.

## Changes

- `strategy/index.js`: `OUTER_HEAD_W` 0.3 to 0.15.
- This note.

## Acceptance (public samples, in-sample)

32 public sample paths, candidate against the current head:

- Head Sharpe 6.70, candidate delta +0.025 (SE 0.020, rho 1.000).
- Delta at doubled costs +0.025; mean gross 0.545.
- Split halves +0.014 and +0.039.
- On two self-generated synthetic sets (48 paths each, pattern
  strengths at 1.0x and 0.7x of nominal) the delta is +0.020 and
  +0.031, doubled-cost delta positive on both.

## Risks

- The measured gain is small next to the desk margin
  (max(0.10, 5% of head Sharpe) plus 4.25 standard errors on 256
  fresh paths); on these numbers alone a pass is not expected. The
  change is submitted as a genuine, robust-direction improvement for
  the desk to judge, replacing the earlier constant-tuning attempt
  that fresh paths rejected.
- Rollback is reverting the one constant.
