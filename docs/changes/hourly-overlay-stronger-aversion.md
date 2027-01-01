# Resolve the overlay hourly, and let the joint step lean with more risk aversion

The overlay re-solved its trust-region QP only every six hours; between
solves it merely clamped the stale book into the ball around the current
tilted book, so its momentum/depth view and its risk model lagged the
book it was supposed to improve. This change resolves the overlay every
hour (`EVERY` 6 -> 1) and raises its variance aversion (`LAMBDA` 32 -> 80)
so the hourly book carries less variance per unit of forecast.

The same holds at the end of the chain. The joint step priced distance
from the previous answer so high (`AWAY` 0.000227) that it used only
about half of the one-step move the desk allows, while its whole-book
aversion was the lowest of the late steps. This change lowers that
distance price to 0.00008, raises the joint step's whole-book aversion
190 -> 280 and halves its departure aversion 40 -> 20, so the extra
distance is spent in the lowest-risk directions; the answer goes 0.54
of the way to the joint book instead of 0.75, which keeps the mean move
inside one step. The tilt step's aversion rises 27 -> 60 to match.

The joint step's own risk price also rises (`RISK` 148 -> 220). Its
whole-book aversion was raised above, but the gradient term that
prices the book's own variance inside the step still used the older,
lower price, so the step kept positions whose variance the raised
aversion would not have bought. Pricing that variance at 220 shrinks
the book selectively, in the directions where variance is dearest,
rather than scaling it down evenly.

On the 32 public sample paths against the current head this moves the
book by about 0.093 on average and raises the Sharpe ratio there, also
at doubled costs; the samples are in-sample, so that number proves
nothing by itself. The reason for the change is that a stale overlay
cannot track a book that itself moves every hour, and the late steps
were leaving most of their allowed step unused while carrying more
variance than their forecasts pay for.
