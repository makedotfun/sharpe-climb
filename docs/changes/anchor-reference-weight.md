# Trust the anchor sleeve and the reference book more

The head blends its anchor sleeve at 35% against the primary drift sleeve,
then blends the resulting head book at 30% against the challenger, and the
joint book weighs the reference book at a risk aversion of 55 against 38 for
its own forecast. On the public samples each of those three weights sits well
below what the sleeves earn: the anchor sleeve is the steadier drift estimate,
the challenger tilt dilutes it, and the joint forecast adds noise the
reference already prices.

This change moves the three weights together: anchor share 0.35 to 0.85,
outer head share 0.3 to 1.0, and joint reference aversion 55 to 90. Nothing
else changes: same signals, same costs in the objective, same rebalance
times, turnover essentially unchanged.

Public samples (tools/backtest.mjs, 32 paths): Sharpe 6.92 against the
head's 6.70, delta +0.22, return correlation 0.979, mean gross 0.594 against
0.547, turnover 0.00302 against 0.00297, and delta +0.27 at double costs.
The same samples mirrored (log prices reflected) give Sharpe 7.01 against
6.81, delta +0.21, so the gain is not a sign-of-drift artefact.
