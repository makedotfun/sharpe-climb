# Wider band, fuller step, heavier head and reference

- `strategy/execution.js`: `BAND` 1.4 -> 2.8, `STEP_DAY` 0.88 -> 1.0.
- `strategy/index.js`: `OUTER_HEAD_W` 0.3 -> 0.5.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 80.

Wider execution band to cut turnover, a full daily step toward the target, more weight on the head book in the outer blend, and a stronger pull toward the reference book in the joint optimisation.
