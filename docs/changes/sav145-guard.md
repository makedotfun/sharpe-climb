# sav145 joint portfolio sizing

The accelerated version averaged 0.530079 gross on the public paths, but
its reported hidden gross was below 0.5. In joint-book.js the variance
penalty coefficient falls from 38.875 to 15 so the optimizer can hold
larger positions. The cost recovery horizon falls from 67 to 55 hours,
raising the cost hurdle on marginal trades. Position limits, stress
multipliers, warm-up and execution timing are unchanged. Sizing stays
inside the solver so the held book tracks its decisions.

The accelerated implementation retains cached volatility previews,
double buffering and reused scratch arrays in the drift calculations.

On 32 public paths, mean gross is 0.590528 and invested share is 0.990885.
Net Sharpe gain is +0.491496 (previously +0.499861), turnover ratio 0.8256,
and double-cost gain +0.810682. The public paired test fails (t = 0.985).
These figures are in-sample. Higher exposure can increase losses.

Removed the unused TURN allocation in drift-phases.js. Calls to turned remain unchanged.

Tuning pass: STRESS_HOLD 0.28 to 0.168, DRIFT_CONF_MAX 2.4 to 1.44 and
REF_CONF_EMA 0.17578125 to 0.140625. On the same 32 public paths the net
Sharpe gain is +0.533497 at mean gross 0.590909, turnover ratio 0.818 and
double-cost gain +0.8604. In-sample only.
