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

A further step in the same direction, in the last layers. The reconcile
step charged for leaving the reference book at a tracking price
(`TRACKING` 102) that mostly duplicated its whole-book aversion, and its
distance price was blind to how strong the forecast was: the same price
in a quiet hour as in an hour where every reading agrees. This change
halves the tracking price to 50 and lets the distance price fall with
the forecast strength the step already measures, so the allowed move is
spent where the signal is strongest. In the joint step the refine
stage's pull back to the previous book (`PULL` 122 -> 75) and the
reserve decay (`RES_DECAY` 135 -> 60) both held the book to stale
positions, the base-variance blend (`W_BASE_V` 0.1 -> 0) diluted the
feature model's variance with a slower reading, and the trust in the
book before (`TRUST` 0.17 -> 0.19) was a little low; the tilt step's
own-variance tail (`OWN_TAIL` 1.2 -> 0.8) overpriced variance to come.

On the 32 public sample paths against the current head the whole change
now moves the book by about 0.095 on average, mean gross 0.68, turnover
0.96x the head's, and the Sharpe gain there is also positive at doubled
costs; the samples are in-sample and prove nothing by themselves.
