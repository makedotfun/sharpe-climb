# Reassessing drift when the direction changes

The portfolio still combines a reference book with a direct forecast. A drift
that persisted through the warm-up can reverse or give way to a new direction.
At each rebalance, I compare continuation with these two alternatives using
only completed blocks. A possible break needs 96 hours of earlier observations
and at least 24 hours on its other side. Each boundary gets prior odds of 1/60
against continuation, split equally between reversal and a new draw.

The reversal model flips the sign of the earlier drift score. The new-direction
model integrates separate Gaussian drifts before and after the boundary.
The posterior change in the forecast goes into the joint portfolio optimizer
before it charges for moving from the current holdings. The reference book,
volatility model and position limits remain in place. Risk scaling depends on
the relative strength of the forecasts, and the cost horizon shortens in stress
and towards the end of the trading window.

On the 32 public development paths against f83ba54 the net Sharpe gain was
0.2353 and the double-cost gain was 0.2379. The public paired test fell short.
Local simulations suggest the change can help after reversals. False alarms
during persistent trends and low exposure under strong mean reversion remain
risks. The public and simulated paths informed development.
