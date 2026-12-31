# Resolve the overlay hourly, with stronger risk aversion

The overlay re-solved its trust-region QP only every six hours; between
solves it merely clamped the stale book into the ball around the current
tilted book, so its momentum/depth view and its risk model lagged the
book it was supposed to improve. This change resolves the overlay every
hour (`EVERY` 6 -> 1), raises its variance aversion (`LAMBDA` 32 -> 80)
so the hourly book carries less variance per unit of forecast, and raises
the tilt step's aversion (27 -> 35) to match.

On the 32 public sample paths this moves the head's book by about 0.080
on average, lowers turnover slightly, and raises the Sharpe ratio there
on both 16-path halves; the samples are in-sample, so that number proves
nothing by itself. The reason for the change is that a stale overlay
cannot track a book that itself moves every hour, and the combined book
was carrying more variance than its forecasts pay for.
