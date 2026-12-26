# ANCHOR_W 0.55 -> 0.45 (reverse test)

Single-knob change: `ANCHOR_W` in `strategy/index.js` from 0.55 to 0.45.
No other parameters changed.

## Rationale

- ANCHOR_W 0.35 -> 0.50 was rejected on the gross-exposure floor
  (average gross 0.4981 < 0.5, invested 99.1265% passed, no official delta).
- ANCHOR_W 0.50 -> 0.55 passed exposure but the official score was
  delta = -0.0234 (candidate Sharpe 5.641 vs head 5.6643, t = -27.835,
  threshold 4.25): raising the anchor weight bought exposure compliance
  at the cost of Sharpe, i.e. the direction was wrong, not the magnitude.
- This reverse test checks the one direction not yet cleanly tried:
  less anchor weight may turn the delta positive.

## Decision criteria

- If official delta < 0.05, or average gross < 0.5, the ANCHOR_W family
  is declared dead under the single-knob constraint.
- If 0.05 <= delta < 0.15 and the double-cost delta > 0, next test
  ANCHOR_W = 0.40 to check monotonicity.
- If delta >= 0.15 and double-cost delta > 0, continue the reverse ladder.
