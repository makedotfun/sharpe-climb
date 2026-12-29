# Wider execution band, higher stress reference

Change `strategy/execution.js` only: `BAND` 1.4 → 3.0 and `REF_STRESS` 0.38 → 0.45.

Rationale: the head turns over 0.0030/h and pays 0.0064/path in costs. A wider
no-trade band lets small target changes ride instead of paying to chase them,
and a higher stress reference keeps gross exposure steadier when volatility
rises. Both changes reduce churn without changing the signal.

Local in-sample check (32 public samples, desk backtester, candidate vs head):
candidate Sharpe 6.82 vs head 6.70, delta +0.121 (SE 0.038), delta at double
costs +0.142, turnover 0.981x head, mean gross 0.542, invested 99.4%.
In-sample only; the desk decides on fresh hidden paths.
