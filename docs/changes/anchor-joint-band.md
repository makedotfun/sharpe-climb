# Retune anchor/joint-book weights and widen execution band

Six constants move together:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 1.0 and `ANCHOR_GAMMA` 12.2 -> 18, giving the anchor book its full weight with a sharper tilt.
- `strategy/joint-book.js`: `AVERSION` 38 -> 12 and `REFERENCE` 55 -> 80, letting the joint book size up more against a longer reference span.
- `strategy/execution.js`: `BAND` 1.4 -> 4, widening the no-trade band so small target moves no longer churn the book.
- `strategy/drift-phases.js`: `NO_DRIFT` 0.25 -> 0.1, lowering the prior share of paths with no drift phase.

No other logic changes.
