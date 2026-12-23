# Sharper drift phases, more weight on no drift

The head's drift posterior mixes two phases outside stress at strengths
0.65 / 1.35 around an average of one, with a 25% prior share of paths
carrying no drift at all. This change widens the phase contrast to
0.45 / 1.55 and raises the no-drift share to 35%: hours are weighted
more decisively toward the phase they fit, and paths whose bars show
no drift are shrunk harder toward zero instead of trading noise.

Nothing else changes: same estimator, same joint book, same execution.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 6.76 vs head
6.70, paired gain +0.056 (SE 0.052, rho 0.998), gain at double costs
+0.023, mean gross 0.536, turnover 1.025x the head's. On an
independent home-built generator matching DESIGN.md's process
(regime-switching volatility, market factor, fat tails, jumps, slow
drifts, spread reversion), the two ingredients each gained
(+0.13 and +0.04 over 64 paths) before being combined.
