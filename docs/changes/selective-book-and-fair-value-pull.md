# A more selective joint book: beta charge, trade band, fair-value pull

The joint book shrinks harder (risk aversion 38 to 44) and charges net
beta exposure 1.8x its modelled market variance, since the common part
of the drift forecast is the least reliable part. A leg trades only
when its target has moved at least 0.02 from the book actually held, and
that held book — not the untraded target — anchors the next decision,
so small re-optimisations do not churn. The gross bonus rises slightly
(4.1e-5 to 6e-5) to keep mean exposure clear of the floor. The drift
posterior puts more weight on no drift at all (25% to 35%), and the
forecast carries a small pull of each log price toward its 72-hour
mean, demeaned across symbols, for the fair-value reversion the
generator plants over days.

Validated on fresh paths from an independent reimplementation of the
DESIGN.md process under three prior families.
