# Anchor-heavy weights and wider execution band

Parameter changes in this PR:

| File | Parameter | Before | After |
| --- | --- | --- | --- |
| `strategy/index.js` | `ANCHOR_W` | 0.35 | 2.0 |
| `strategy/index.js` | `PRIM_MOM` | 0.06 | 0.12 |
| `strategy/index.js` | `QP_CAP` | 1.0 | 1.2 |
| `strategy/execution.js` | `BAND` | 1.4 | 4.0 |

Rationale: weight the anchor sleeve much more heavily (`ANCHOR_W`), double the primary momentum tilt (`PRIM_MOM`), allow slightly more QP leverage headroom (`QP_CAP`), and widen the execution no-trade band (`BAND`) so the heavier anchor target is not churned by small deviations. No other logic changes.
