# Adaptive turnover penalty with a stronger reference anchor

## Change
In `strategy/joint-book.js`:
- `REFERENCE` goes from 55 to 65, anchoring the joint book slightly
  more strongly to the reference book.
- The per-symbol trading-cost charge `k` is scaled by an adaptive
  penalty based on current gross exposure:
  `level = clamp((grossOf(held) - 0.5) / 0.15, -1, 1)`,
  `penalty = 0.85` on the first decision, otherwise `1 + 0.2 * level`.
  When the book is already heavily invested, further turnover must
  clear a higher cost hurdle; when it is light, trading is cheaper.
No other parameters change.

## Local evidence (in-sample, public samples only)
Backtested with the repository's own `tools/backtest.mjs` on the 32
public sample paths against the current head (head Sharpe 6.700):
- ΔSharpe +0.108, paired SE 0.033, rho 0.998
- Double-cost ΔSharpe +0.139, cost and floor checks pass
- Neighbouring settings are consistently positive (REFERENCE 60:
  +0.110; 70: +0.111; penalty scale 0.15 at REFERENCE 65: +0.112),
  so the result is not a single-point spike.
These are in-sample numbers on public paths and prove nothing about
the desk's fresh synthetic paths; submitting for the paired check.
