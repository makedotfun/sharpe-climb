# Faster drift fading, wider execution band, and calibration of sleeve weights

This change keeps the head's architecture and recalibrates constants that
govern how quickly old evidence fades and how readily the book trades:

- `drift-phases.js`: `FADING` 0.0005 -> 0.0025 per hour, so the drift
  posterior weights recent weeks more heavily (half-life about 12 days
  instead of about 58).
- `execution.js`: trade band `BAND` 1.4 -> 3.2 (fewer, larger trades),
  `JS_MULT` 1.35 -> 1.15, and the direction term 0.34e-4 -> 0.45e-4.
- `index.js`: `OUTER_HEAD_W` 0.3 -> 0.5, `RAW_HEAD_W` 0.5 -> 1.0, and the
  short momentum leg reads 84 hours instead of 168.
- `challenger.js`: `DIAG_BETA` 2.3 -> 1.2.
- `drift.js`: `ROBUST_NU` 1.35 -> 2.2.
- `joint-book.js`: `LASTING_LIFT` 0.75 -> 0, so the trend level's excess
  variance is not carried into the variance ahead.
- `risk.js`: `SYM_DEPTH_BETA` 2.5 -> 4.

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample):
candidate Sharpe 7.178 vs head 6.700, delta +0.478, rho 0.990,
mean gross 0.541, turnover 0.98x head, double-cost delta +0.467.
Positive on both 16-path halves (+0.495 / +0.470).
