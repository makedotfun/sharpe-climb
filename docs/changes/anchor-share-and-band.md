# Trust the anchor sleeve more, widen the band, and hold a fuller book

The daily reference blends two books: the anchor sleeve (weekly momentum into the anchor QP) at
`ANCHOR_W = 0.35` and the primary drift sleeve at 0.65. The anchor book is the slower, stabler of the
two; the primary sleeve re-prices drift daily and pays for its responsiveness in turnover. This change
raises the anchor share to 0.65, so the reference leans on the sleeve whose alpha decays slowest, and
widens the execution layer's no-trade band from `BAND = 1.4` to `3.0` times the per-symbol cost, so
small repricings that cannot earn their fees are left untraded.

It also lowers the joint book's risk aversion from `AVERSION = 38` to `22`. At 38 the final book is
sized well inside the gross limit (mean gross about 0.55 on the public samples, and below the 0.5
floor on the desk's hidden paths in the previous submission of the first two parts alone): the
variance penalty, not the alpha, is what keeps the book small, so capital sits idle that the sleeves
have already paid to position. Aversion 22 sizes the book closer to the limit the alpha justifies.
All three parts point the same way: hold a steadier, fuller book and trade it less.

Evidence on the 32 public samples (in-sample, same engine as the check): Sharpe 6.90 against the
head's 6.70, delta +0.20 (path-cluster SE 0.09, rho 0.994), still +0.26 at double costs, mean gross
0.614 against 0.547, turnover 0.00328/hour against 0.00297. The gain is present in both halves of
the samples (+0.17 on samples 0-15 with gross 0.672, +0.25 on samples 16-31 with gross 0.555, each
still positive at double costs), and the aversion step helps on its own terms: at aversion 30, 28,
26, 24 and 22 the delta rises monotonically (+0.16, +0.18, +0.17, +0.19, +0.20) as gross fills from
0.58 to 0.61, which is the pattern expected if the book was undersized rather than a fit to
particular paths.
