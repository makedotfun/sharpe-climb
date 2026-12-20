# Slightly higher joint-book risk aversion, gross kept by the bonus

The joint book sizes positions against its forecast with `AVERSION = 38` and
fills leftover gross where it adds least risk via `GROSS_BONUS = 4.1e-5`.
This change raises the aversion to 46 and the gross bonus to `5e-5`, so the
book is a little more selective about variance per unit of expected return
while mean gross stays near the head's (0.538 vs 0.547 on the public
samples, turnover 0.0029/h vs 0.0030/h).

Selection was deliberately not by maximum public-sample gain: neighbouring
aversion values (42-52, with and without the bonus and a wider execution
band) were checked for plateau behaviour, split-half/quarter consistency
and path-bootstrap stability on the public samples, and on an independent
synthetic generator built from DESIGN.md's description across several
priors (pattern strength weak/base/strong/absent, higher volatility,
multiple seeds). The aversion increase was the only family that was
non-negative in most of those settings; signal-amplifying changes that
looked best on the public samples were not.

Public samples (in-sample): Sharpe 6.76 vs head 6.70, paired delta +0.064
(SE 0.049, rho 0.9989), delta at 2x costs +0.021, floors pass.
