# Stabilize the drift estimate when volatility clusters

The existing drift estimator uses Student weights and a forward volatility filter. A large return can still pull the estimated drift too far when the following hours show unusual dispersion. At a decision time, some of those hours are already closed.

- Walk the closed prefix backward. Combine the standardized squared idiosyncratic residual with range variance, centered across symbols to reduce sensitivity to a common volatility jump.
- Decay that signal over roughly eight hours, saving the running value before folding in the current observation. Scale the robust score by a factor bounded between 0.7 and 1.3. The newest hour has unit weight under this correction.
- As the prefix grows, shift the portfolio from the reference toward the direct forecast and shorten the horizon for recovering costs. Attenuate the direct signal in stress. Keep the existing inventory, factor hedge, and gross constraint.

## Public check

Compared with f83ba547fbf010c83d6a652a8b9ab4e321239422 using the repository backtester on 32 public samples. Both runs agreed. Net Sharpe increased from 6.700 to 6.863, with a paired standard error of 0.080 on the gain. At twice the costs the gain was 0.057. Mean gross was 0.577, invested share 99.4%, turnover 1.073 times the reference.

The public samples informed development. The gain falls short of their 0.335 margin even before the significance requirement. The desk decides on fresh simulated paths. These numbers provide no evidence of live trading performance.

