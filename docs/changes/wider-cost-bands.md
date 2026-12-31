# Wider cost bands, more weight on the reference book

The head trades a little too eagerly for the venue's costs. This change
widens the three deadbands that gate small trades and trusts the reference
book more in the final joint optimisation:

- `strategy/joint-book.js`: `REFERENCE` 55 -> 85, so the final book stays
  closer to the reference sleeves' book and moves less on the joint
  forecast's hourly noise.
- `strategy/execution.js`: `BAND` 1.4 -> 3.0, so a leg only trades when
  the target move is at least three times its unit cost.
- `strategy/challenger.js`: `BAND_BASE` 0.024 -> 0.032, a wider adaptive
  deadband on the blended challenger book.

Nothing else changes: same signals, same risk model, same gross limits.
Turnover falls about 4% and the book tracks the head closely.

Public samples (`tools/backtest.mjs`, 32 paths, in-sample): Sharpe 6.88
against the head's 6.70, paired delta +0.176 (SE 0.070, rho 0.997),
delta at double costs +0.244, mean gross 0.548, invested 99.4%.
Both 16-path halves improve (+0.14 and +0.22). This is in-sample
evidence only; the check's hidden paths decide.
