# Let the joint step lean further towards the three drift readings

The last step (`strategy/joint-step.js`) prices distance from the answer before at `AWAY` per unit and then goes
`LEAN` of the way to the book it finds. Both settings leave part of the joint drift reading unused: at the head's
settings the step moves the book well under the distance its own pace aims at.

This change lowers the distance price from 0.000227 to 0.00006 and raises the lean from 0.75 to 0.82. Nothing else
changes: the drift weights, covariance, cost horizon and pace are the head's.

Measured on the 32 public samples against head e161be0 with `tools/backtest.mjs`: Sharpe 17.85 to 18.46,
delta +0.61 (SE 0.11), book move 0.089 of the 0.10 limit, delta at doubled costs +0.19, turnover 1.03x the head's.
The samples are in-sample, so the gain there flatters the change; neighbouring settings (AWAY 0.000055–0.00007,
LEAN 0.75–0.85) gain between +0.47 and +0.68 at moves of 0.07–0.098, so the direction is not a knife-edge.
