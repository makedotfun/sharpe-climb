# Paired-covariance and convexity-aware second lean step towards own drifts

`own-drift.js` and `lean.js` filter idiosyncratic pool-depth and return innovations and lean the overlay book towards those
drifts before the outer drift tilt (`drift-tilt.js`). Even after `lean.js`'s first step (`WHOLE = 60, RATE = 0.00325`),
three structural terms in the Second Markets remain unpriced in `own-drift.js` / `lean.js`:

1. **Simple-return convexity (`+0.5 * variance`)**: `own-drift.js` estimates expected log returns while portfolio PnL is
   earned in simple returns (`exp(r) - 1`). Adding half of each symbol's conditional variance ahead (matching `joint-book.js`)
   avoids negative-convexity shorts in high-variance pools and prices positive convexity accurately.
2. **Linked `JITOSOL–SOL` idiosyncratic covariance**: `own-drift.js` discounts `JITOSOL` and `SOL` when extracting the market
   factor because they share idiosyncratic shocks (`pair.js`), yet `lean.js` treated their residual covariance as diagonal.
   Including `0.7 * link * sqrt(own_JITOSOL * own_SOL)` (updated at volatility refits) prices joint `JITOSOL + SOL` exposure
   and relative-value tilts properly.
3. **Faster 25-hour companion filter and sub-hourly confirmation**: Blending a 25-hour decay filter alongside the 37-hour
   filter with exponentially smoothed non-carried within-hour pool depth changes (`log(c_depth / o_depth)`) and bar close
   location (`(2*log(c) - log(h) - log(l)) / (log(h) - log(l))`) captures fresh drift arrivals earlier.

`lean.js` preserves the first stage (`WHOLE = 60, RATE = 0.00325`) as the exact reference book and takes a second bounded step
(`WHOLE = 80, APART = 33`) governed by a smooth quartic distance-price feedback above `0.059` so final moves after
`drift-tilt.js` stay safely below `0.10`.
