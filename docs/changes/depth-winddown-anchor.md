# Slower drift, anchor-heavy reference, thin-pool penalty, long wind-down

The head's slow drifts persist for weeks, but its drift estimators forget
with a 144-hour half-life, the final book is pulled away from the anchor
sleeve that carries the most persistent signal, thin pools are not
penalised enough for their impact, and trades late in the scored window
are charged as if they had as long to earn their cost as early ones.
This change:

- Lengthens the drift-estimator half-life from 144h to 160h in the anchor,
  primary drift, and challenger sleeves (`anchor.js`, `drift.js`,
  `challenger-state.js`), matching the weeks-long drift horizon and
  cutting estimator noise.
- Raises the anchor sleeve's share of the baseline book from 0.35 to 0.90
  and the raw baseline's share in the execution anchor from 0.5 to 0.8
  (`index.js`), so the challenger overlay tilts the book instead of
  dominating it.
- Doubles the joint book's reference aversion (55 to 110 in
  `joint-book.js`), keeping the final book closer to the reference
  opinion and reducing variance from the second opinion.
- Widens the execution no-trade band from 1.4x to 3.5x the per-unit cost
  and, once a trade clears that band, steps all the way to the target
  instead of 88% of the way (`execution.js`): small repricings that
  cannot pay their fees are skipped, worthwhile ones are not left
  permanently part-filled.
- Doubles the JITOSOL/SOL spread tilt in the primary drift alpha
  (1.2 to 2.4 in `drift.js`); the tilt remains gated by its own
  shadow track record.
- Nearly triples the thin-pool variance penalty (`SYM_DEPTH_BETA` 2.5 to 7
  in `risk.js`): when a symbol's pool is shallower than its own recent
  average, its modelled variance rises that much faster, so the book
  shrinks there instead of paying impact the alpha cannot cover.
- Stretches the joint book's wind-down from the last 100 hours to 400
  (`joint-book.js`), so the cost hurdle rises gradually over most of
  the scored window as trades have less and less time to pay; drops the
  lasting-lift variance term (0.75 to 0), which double-counted trend
  variance the long-run term already carries; and nudges the gross
  bonus up (4.1e-5 to 5e-5) so the book stays filled where it adds
  least risk.

Public samples (32 paths, in-sample): Sharpe 7.35 vs head 6.70
(delta +0.646, rho 0.981), mean gross 0.566, turnover 0.92x the head,
delta at doubled costs +0.753. The same change on mirrored sample
paths (returns inverted) gives delta +0.702 with gross 0.569 and
delta at doubled costs +0.798, and all four 8-path quarters of both
the public and mirrored samples are positive.
