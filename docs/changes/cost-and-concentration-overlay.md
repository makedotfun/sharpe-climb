# Cost and concentration overlay, with nearer-head constants

Small structural changes around the existing sleeves; no new signal and
no change to the anchor/primary sleeve balance (`ANCHOR_W` stays 0.35).

Final-book overlay in `strategy/index.js`, applied to whatever book the
joint layer returns:

- dust weights below 0.005 are dropped to zero;
- any single name is capped at 0.4 of gross;
- a leg is not traded for a change smaller than 0.006 against the
  previous final book (a deadband), so small target wiggles do not pay
  fees and impact;
- the dust/cap overlay shrinks mean gross toward the 0.5 exposure
  floor, so the overlaid book is then lifted uniformly toward a target
  gross of 0.65 (lift capped at 1.6x, gross still capped at 1). The
  previous attempt without the lift was refused by the check on the
  gross floor alone (mean gross 0.4756 on fresh paths vs 0.515 on the
  public samples).

Constant adjustments, each in the direction of trading less or trusting
the reference book more:

- `OUTER_HEAD_W` 0.3 -> 0.45 and `RAW_HEAD_W` 0.5 -> 0.4: the blended
  references lean more on the head vector and less on the challenger.
- `PRIM_MOM` 0.06 -> 0.09, `QP_CAP` 1.0 -> 1.15.
- `CHAL_GAMMA` 3.5 -> 2.6 (`strategy/challenger.js`).
- `AVERSION` 38 -> 48 and `REFERENCE` 55 -> 72
  (`strategy/joint-book.js`): the joint book is more risk-averse and
  stays closer to its reference.
- `BAND` 1.4 -> 2.3 (`strategy/execution.js`): a wider no-trade band
  in the execution layer.

Local backtest on the 32 public sample paths against head
`aafda5b4c6c7b2895965ceee9ff869ad481bce4e`
(`node tools/backtest.mjs --candidate <candidate>/strategy --head <head>/strategy --json`):

- candidate Sharpe 7.07 vs head 6.70, delta +0.37, SE 0.176, rho 0.984
- double-cost delta +0.31; turnover ratio 1.07
- floors pass: mean gross 0.581, invested 99.2%
- split-half on the public samples: delta +0.22 on paths 0-15 and
  +0.56 on paths 16-31

Disclosure: the public samples are in-sample for this tuning. The
components above were selected from a scan of roughly 150 near-head
variants (final-book overlays and single-constant changes) on these
same 32 paths, keeping only changes that were positive in both
split halves, so the in-sample delta is upward-biased by selection.
The check's fresh paths are the real test.
