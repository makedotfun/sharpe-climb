# Trust the anchor sleeve and the reference book more

The head splits its book across the anchor sleeve (35%), the primary drift
sleeve, the challenger, the execution layer's forecast tilt and the joint
book's own forecast. On the public samples the anchor sleeve and the
reference book carry most of the gain, while the forecast opinions mostly
add variance and turnover.

This change only recalibrates blend weights and cost bands, no new signals:

- anchor sleeve weight 0.35 -> 0.8, its momentum share and gammas retuned;
- joint book: reference weight 55 -> 80, forecast aversion 38 -> 8, so the
  final book stays closer to the reference book;
- wider execution no-trade band (1.4 -> 2.5) and higher challenger cost
  multiplier, trading less where the edge is thin;
- challenger gamma and pair tilt retuned, outer/raw head blends raised.

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample): candidate
Sharpe about 7.04 vs head 6.70, delta about +0.34, rho about 0.975, gross
about 0.68, delta at double costs about +0.44. Positive on both 16-path
halves and on mirrored/shifted variants of the samples. This is in-sample
evidence only; the check's hidden paths decide.
