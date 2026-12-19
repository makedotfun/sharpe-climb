# Fresher drift posterior, restored CBBTC leg, steadier anchor

The joint book's constants interact, so this recalibrates them as one piece:

- `strategy/drift-phases.js`: `FADING` 0.0005 -> 0.0035. The drift posterior weights old hours almost as much as new ones, so it averages over regimes that have already turned; fading faster lets it follow the current phase.
- `strategy/joint-book.js`: CBBTC's forecast drift is scaled by 2.5. It is the low-beta, low own-volatility, cheapest-fee leg, and its posterior drift is scaled by its own volatility, so the forecast understates the position the book should hold in it.
- `strategy/joint-book.js`: `AVERSION` 38 -> 32 and `HOLD` 67 -> 60, so the book takes the fresher forecast at a slightly larger size and amortises trades over a slightly shorter hold.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.8, anchoring the joint problem mostly to the steadier anchor sleeve.

Evidence (in-sample, public paths): `tools/backtest.mjs` over the 32 samples gives Sharpe 7.21 against the head's 6.70 (delta +0.513, rho 0.975), mean gross 0.562, turnover 1.02x the head, and delta +0.485 at doubled costs. On the same samples mirrored and started 48 hours later (128 paths in all) the delta is +0.506, positive on both halves of the sample set and in every variant. These are in-sample numbers; the check's fresh paths decide.
