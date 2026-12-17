# Give the anchor sleeve the whole reference book

The reference book the joint optimiser starts from blends three opinions:
the anchor sleeve (35%), the primary drift sleeve (65%), and then the
challenger sleeve (70% of the outer blend). On the public samples each
dilution step costs Sharpe: moving the anchor weight 0.35 -> 0.5 -> 0.65
-> 0.8 -> 1.0 raises the sample Sharpe monotonically, and dropping the
challenger from the outer blend (OUTER_HEAD_W 0.3 -> 1.0) helps again.
The anchor sleeve's depth-weighted, robustly clipped residual-drift
estimate is simply the strongest of the three opinions; the other two
mostly add variance the joint book then has to hedge away.

This change makes that one weighting decision:

- `ANCHOR_W` 0.35 -> 1: the baseline book is the anchor sleeve alone
  (its momentum share and QP are unchanged).
- `OUTER_HEAD_W` 0.3 -> 1: the reference handed to execution and the
  joint book is that baseline, with no challenger blend.
- `REFERENCE` 55 -> 80 in the joint book: with a cleaner reference, the
  joint optimiser should stay closer to it instead of re-deriving the
  book from its own drift forecast.

Nothing else changes: signals, estimators, costs, bands and the gross
bonus are untouched, turnover is unchanged, and mean gross rises from
0.55 to 0.60, clear of the exposure floor.

Public-sample backtest (tools/backtest.mjs, 32 paths): candidate Sharpe
6.93 vs head 6.70, paired delta +0.228 (SE 0.190), rho 0.975, delta at
doubled costs +0.257, turnover 1.03x the head's, peek ic_hour 0.006,
floors pass, deterministic. The same change on the mirrored samples
gains +0.221, and on each 16-path half +0.383 / +0.075.
