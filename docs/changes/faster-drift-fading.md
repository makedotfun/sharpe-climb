# Faster drift fading, more weight on the reference book

The drift posterior discounts old hours at FADING = 0.0005/h, a half-life of
about eight weeks. Both the public samples and fresh paths from an
independent approximate generator (regime-switching volatility, rotating
slow drifts, mean reversion, JITOSOL–SOL spread) prefer a faster fade:
FADING = 0.002/h (half-life about two weeks), so the drift estimate tracks
the current drift rather than the average drift of the whole prefix.

The joint book also leans harder on the reference book (REFERENCE 55 → 75)
with slightly higher risk aversion (AVERSION 38 → 42), and the final book
is scaled by 1.1 to keep mean gross exposure comfortably above the 0.5
floor after those changes shrink it.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 6.82 vs head 6.70,
Δ̂ +0.12, Δ̂ at double costs +0.14, mean gross 0.555, turnover about
0.0029/h, positive on both 16-path halves. On five fresh 96-path sets from
the approximate generator (including faster/slower drift rotation and
stronger/weaker mean-reversion variants) Δ̂ ranged +0.12 to +0.39.
