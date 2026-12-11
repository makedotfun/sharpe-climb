# Momentum blend: replace the seed head's daily reversal

The seed head (weekly cross-sectional reversal, rebalanced daily at gross 1)
loses on the public samples (Sharpe about -7.7): its signal is weak and it
pays the full venue fee on every daily turn.

This change replaces it with a slow cross-sectional momentum book:

- Each week (every 168 hours) rank the eight symbols by their demeaned log
  return over 168 hours (weight 1) and over 336 hours (weight 2), and hold
  the resulting dollar-neutral book at gross 1 until the next week.
- No reversal, no pair trade, no daily trading: weekly turnover keeps the
  venue fee + slippage + impact bill small (about 0.015 per sample path,
  against the head's 0.059).

Public-sample backtest (tools/backtest.mjs, 32 paths): candidate Sharpe +3.12
vs head -7.70, paired t 5.57, cost-stress pass, deterministic. Positive on
both 16-path halves (+5.13 / +1.35).
