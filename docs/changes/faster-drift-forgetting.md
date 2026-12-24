# Forget old drift evidence faster, and expect less of the present phase to last

The head's drift posterior weights an hour from 500 hours ago almost as much
as a recent one (FADING 0.0005/h, an effective memory near 2000 hours, longer
than a whole 672-hour path), and it carries 75% of the present phase's excess
drift strength into the coming days (LASTING 0.75). But the drifts and the
regime phase decorrelate over weeks, not months: stale hours mostly add noise
to today's drift estimate, and a strong phase today is weak evidence about
next week.

This change shortens the memory (FADING 0.0025/h) and lowers the carried
excess (LASTING 0.35). Nothing else changes. The direction is smooth in both
constants, not a tuned spike: smaller steps the same way help less, larger
steps help more until the gross-exposure floor binds.

Public samples (tools/backtest.mjs, 32 paths, in-sample): Sharpe about 6.84
against the head's 6.70, delta about +0.14 at rho about 0.998, turnover about
0.9x the head's, delta still positive at double costs. The same sign holds on
mirrored prices, shifted starts, and both sample halves.
