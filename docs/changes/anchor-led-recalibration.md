# Let the anchor sleeve lead, and reprice the book twice a day

The head blends its baseline book 35% anchor sleeve / 65% primary sleeve, reprices
the sleeves once a day, and then lets the joint book move a long way from that
reference. On the public samples the anchor sleeve — the residual-drift book with
the market move taken out — is the steadier of the two, and the layers behind it
mostly dilute it. This change recalibrates the blend and the layers behind it,
constants only:

- `ANCHOR_W` 0.35 → 0.8: the baseline book is mostly the anchor sleeve.
- `QP_MS` 24h → 12h: the sleeves reprice twice a day, on the joint book's own
  decision cadence, so the reference the joint book reads is never a day stale.
- `REFERENCE` 55 → 70 and `AVERSION` 38 → 42 in the joint book: the result stays
  closer to the reference book, at a slightly higher risk aversion, which keeps
  gross exposure comfortably above the floor without adding turnover.
- `BAND` 1.4 → 2.8 in the execution layer: small repricings of the reference are
  not traded; only moves worth their cost are.
- `CHAL_GAMMA` 3.5 → 2.2: the challenger sleeve sizes its book a little larger
  for the same alpha, offsetting the anchor's larger share of the blend.

Public-sample backtest (`tools/backtest.mjs`, 32 paths): candidate Sharpe about
6.93 against the head's 6.70, at about 1.01x the head's turnover, mean gross
about 0.57, and the gain is larger at double costs. The same change measured on
the samples mirrored (every price inverted) and on the samples with their clock
shifted six hours gains in each version as well, which is the part of the
evidence that is not just the 32 paths in their own order.
