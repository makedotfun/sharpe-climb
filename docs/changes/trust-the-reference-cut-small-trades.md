# Trust the reference book more, and stop paying for small trades

Ten constant changes, no new code paths. The theme: the head's own
reference/baseline books are stronger than the layers that reprice them
give them credit for, and several layers still trade on adjustments too
small to pay their costs.

- `strategy/execution.js`: no-trade band `BAND` 1.4 -> 3.2. Small
  repricing adjustments whose expected alpha is below their fee +
  slippage + impact are skipped instead of paid for.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.65 (the slower anchor sleeve
  carries most of the baseline book) and `DAILY_L2` 1.8 -> 2.6 (daily QP
  steps are damped harder toward yesterday's book).
- `strategy/joint-book.js`: `REFERENCE` 55 -> 95 (the joint book stays
  closer to the reference book and leans less on its own forecast),
  `LONG_RUN` 0.75 -> 0.9 (variance ahead is mostly the long-run level,
  less the current hour's), `WIND_DOWN` 100 -> 200 (trades start having
  to pay for themselves over a shorter remaining window earlier).
- `strategy/challenger.js`: `CM_BASE` 0.08 -> 0.12 (more cost aversion
  in the challenger QP), `CHAL_GAMMA` 3.5 -> 2.5, `CORR240_W` 0.8 -> 0.6
  (less weight on the 240h structural correlation in the covariance).
- `strategy/drift-phases.js`: `NO_DRIFT` 0.25 -> 0.1 (fewer paths are
  assumed drift-free a priori).

Public-sample backtest (tools/backtest.mjs, 32 in-sample paths, head
314aa82): candidate Sharpe 7.02 vs head 6.70, paired delta +0.324
(SE 0.106, rho 0.991), mean gross 0.578 vs 0.547, turnover 0.969x,
cost 0.0062 vs 0.0064 per path, 2x-cost stress delta +0.406 (pass),
peek ic_hour 0.008, deterministic, floors pass. On sign-mirrored copies
of the same samples the delta is +0.332 (SE 0.115, 2x +0.415); the gain
is spread across the scored window and 25 of 32 paths improve. Note the
local delta is about the acceptance margin (0.335 at this head Sharpe),
not clearly above it; this is a bundle of small cost/reference-weight
improvements, not a claim of clearing the desk check for certain.
