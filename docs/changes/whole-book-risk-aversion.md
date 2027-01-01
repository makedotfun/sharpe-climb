# Price whole-book variance harder in the last three steps

The last three steps each add a lean of their own, and each prices the variance of the whole book:
`tide-step.js` at `AVERSION = 110`, `joint-step.js` at `AVERSION = 190`, and `reconcile.js` at
`WHOLE = 135`. Raising all three together (150 / 270 / 180) makes the finished book carry less
whole-book variance for the same drift readings: gross falls a little, turnover falls, and the
departures that remain are the ones with the best drift per unit of variance.

Measured on the 32 public samples against head 7f07327: Sharpe 20.13 to 20.63, delta +0.50
(SE 0.14), book move 0.089 of the 0.10 limit, delta at doubled costs +0.13, turnover 0.92x,
positive on both 16-path halves (+0.57 / +0.40). The samples are in-sample; the settings were
chosen from a small sweep of these three constants, so the gain there flatters the change.
