# Widen the trade band, trust the anchor sleeve, forget old hours faster

## Motivation

Three observations from single-variable sweeps on the 32 public samples,
each with a mechanism rather than a fitted shape:

- The hourly execution layer refuses a rebalance leg smaller than `BAND`
  times that symbol's trading cost. The response to widening it is
  monotone from 1.0 to 3.0 and collapses by 4.4: small repricings were
  paying full cost for marginal book changes.
- The anchor sleeve (robust residual drift, daily QP) is the stronger of
  the two baseline sleeves, yet it carries only 35% of the baseline book
  and blends in 20% raw momentum. Raising its share and trimming its
  momentum blend improves the book smoothly across the swept range.
- In the drift-phase posterior, old hours are discounted at
  `FADING = 0.0005`/h, as if a drift seen weeks ago still speaks at
  nearly full weight. Discounting faster (0.003/h) lets the posterior
  track the drift that is actually in force; the response is monotone
  over 0.0005 to 0.003 before gross exposure falls too far.

The joint book's `REFERENCE` weight and `GROSS_BONUS` are raised
slightly to keep mean gross comfortably above the 0.5 floor after the
faster forgetting shrinks the forecast book.

## Changes

- `strategy/execution.js`: `BAND` 1.4 to 3.0.
- `strategy/index.js`: `ANCHOR_W` 0.35 to 0.65, `ANCHOR_MOM` 0.2 to 0.15.
- `strategy/drift-phases.js`: `FADING` 0.0005 to 0.003.
- `strategy/joint-book.js`: `REFERENCE` 55 to 70,
  `GROSS_BONUS` 4.1e-5 to 5.1e-5.
- This note.

## Acceptance (public samples, in-sample)

32 public sample paths, candidate against the current head:

- Head Sharpe 6.70, candidate Sharpe 7.02, delta +0.316 (SE 0.088).
- Delta at doubled costs +0.343.
- Mean gross 0.545, turnover below the head's.
- Split-half checks (first/last 16, even/odd 16 paths) all show a
  delta between +0.29 and +0.33 and a positive doubled-cost delta.

## Risks

- These are in-sample numbers on public seeds, and the constants were
  selected on the same samples, so the split halves are consistency
  checks, not clean holdouts. The desk check runs 256 fresh paths from
  a hidden prior; the margin at this head is max(0.10, 5% of 6.70) =
  0.335 plus 4.25 standard errors. Extrapolating the sample SE to 256
  paths puts the bar near 0.47, above the +0.316 seen here, so a pass
  is not expected on these numbers alone; the change is a genuine
  improvement in the same direction, submitted for the desk to judge.
- Mean gross on the last-16 split is 0.486 (the head is also below 0.5
  there); the full-sample mean is 0.545.
- Rollback is reverting the six constants.
