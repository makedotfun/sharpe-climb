# Trust the anchor book more, and defer trades out of thin-pool hours

## Summary

Two coupled changes, each validated on the public samples with split-half
checks (paths 0-15 and 16-31 both positive):

1. **Anchor-trust recalibration.** The daily reference blend weights the
   anchor sleeve at 0.35 against the primary drift sleeve; on the samples
   the anchor sleeve is the steadier earner, and raising its share is
   monotone (0.35 -> 0.5 -> 0.65 -> 0.8 all improve the paired Sharpe).
   `ANCHOR_W` 0.35 -> 0.8, the momentum share inside the anchor book
   `ANCHOR_MOM` 0.2 -> 0.05, the outer reference blend `OUTER_HEAD_W`
   0.3 -> 0.5 and `RAW_HEAD_W` 0.5 -> 0.7 (trust the reference book more,
   trade the challenger overlay less), the joint book's reference aversion
   `REFERENCE` 55 -> 110, and the challenger QP gamma `CHAL_GAMMA`
   3.5 -> 2.5.

2. **Cost-regime-aware execution.** The per-unit trade cost kappa (venue
   fee + 2 bps slippage + the $10,000 constant-product impact term) is
   highly persistent and spikes when pools thin. Each asset's cost is
   tracked with an EWMA (weight 0.06/h); the QP trade fee is multiplied by
   `clip((kappa / kappa_ewma)^1.5, 1, 5)` and the no-trade band widens by
   `clip(kappa / kappa_ewma, 1, 4)`, so discretionary trades defer out of
   expensive hours and are never priced cheaper than the head prices them.
   Base band 1.4 -> 2.2, `JS_MULT` 1.35 -> 1.0, `STEP_DAY` 0.88 -> 1.0,
   the fee horizon amortizes over the scored time remaining
   (`clip((28 - dayFloat) / 8, 0.25, 1)`), the stress fee slope moves
   0.6 -> 1.0, and the market-factor penalty in `risk.js` moves 2.0 -> 1.5
   so gross exposure stays well clear of the 0.5 floor while execution
   defers trades.

## Local verification (32 public sample paths, `tools/backtest.mjs`)

- Paired delta = +0.34 annualised Sharpe vs the head; split halves
  +0.43 / +0.27 (16 paths each).
- Floors pass with margin: mean gross 0.61 (head 0.55), invested 99.6%.
- Turnover about 1.01x the head; delta at 2x costs +0.43 (still positive).
- Candidate Sharpe about 7.04 vs head 6.70 on the samples. In-sample
  numbers prove nothing; the desk decides on fresh paths.

Disclosure: this entry was built with AI assistance (Muse) for the
make.fun desk round.
