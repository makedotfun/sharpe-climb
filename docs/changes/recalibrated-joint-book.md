# Recalibrated joint book: fresher drifts, longer wind-down, restored low-beta leg

The final joint book is recalibrated as one piece, because its constants interact:

- `strategy/drift-phases.js`: `FADING` 0.0005 -> 0.004. Old hours say much less about today's
  drift; the posterior follows the current drift phase instead of averaging over months.
- `strategy/joint-book.js`: `AVERSION` 38 -> 32 (the other levers below shrink the book;
  lower aversion restores mean gross exposure to about 0.57 on the sample, safely above
  the 0.5 floor, while the cost hurdle keeps the book selective),
  `HOLD` 67 -> 58 and `WIND_DOWN` 100 -> 400 (trades must pay sooner, and the end-of-window
  taper starts far earlier, so late trades that cannot amortise are not made),
  `GROSS_BONUS` 4.1e-5 -> 5e-5 (keeps gross exposure up where it adds least risk), and the
  cost hurdle becomes sublinear, `0.006 * (c / 0.006)^0.7 / hold`, so expensive legs are
  held to a longer amortisation than cheap ones without being shut out entirely.
- `strategy/joint-book.js` forecast: CBBTC's drift is scaled by 2.8. It is the low-beta,
  low own-volatility, cheapest-fee leg; the drift posterior scales with own volatility and
  the cost hurdle plus the book's own variance discount it twice, so its forecast is
  systematically too small relative to the other legs.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.9. The reference book the joint problem is
  anchored to is mostly the anchor sleeve, which is the steadier of the two opinions.
- `strategy/pair.js`: `AHEAD` 100 -> 160, averaging the pair's expected move over a longer
  horizon, matching the longer wind-down.

On the 32 public sample paths (in-sample) this raises Sharpe by about +0.65 against the
head (+0.71 at doubled costs), trades about 0.90x the head's turnover, and keeps mean
gross exposure around 0.57 on the sample window, invested about 99% of scored hours.
