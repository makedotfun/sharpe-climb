# Anchor-heavy blend, wider execution band, softer challenger

Three parameter changes, no structural change:

- `strategy/index.js`: `ANCHOR_W` 0.35 → 0.85. The anchor sleeve (anchor QP plus raw
  momentum) carries most of the baseline book; the primary drift sleeve becomes a
  diversifier instead of the main position.
- `strategy/execution.js`: `BAND` 1.4 → 3.2. A wider no-trade band around the
  reference book, so hourly repricing only trades when the forecast edge is large
  enough to pay the venue fee plus impact.
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 → 2.2. Lower risk aversion in the
  challenger QP, letting it size closer to its alpha.

Rationale: each change is monotone in the same direction on the public samples
(anchor weight and band width both improve paired Sharpe as they rise, plateauing
near the chosen values), and the combination is consistent across both halves of
the sample set rather than driven by a few paths. Turnover is unchanged and the
gain survives doubled costs, so the improvement is not bought with trading.

In-sample (32 public paths, official backtester): Sharpe 6.70 → 6.95, paired
Δ̂ +0.250, ρ 0.9945, mean gross 0.568, turnover 0.0030/h, Δ̂ at 2x costs +0.271.
Split-half Δ̂: +0.246 (first 16) and +0.260 (last 16).
