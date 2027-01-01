# Run the joint step twice, and answer most of the way to the second book

The head's last step (`joint-step.js`) weighs one book against three readings
of the own drifts and the feature model, then answers part of the way to it.
A price on distance from the answer before it, a pace budget for that
distance and a lean share of 0.75 all hold it back, because that step was
itself one move-limited change. The book it hands over is still short of the
book its own readings justify, in the same way every earlier step was short
of the next one.

`strategy/second-joint.js` runs that same joint step a second time, with its
own state, on the answer the first one gave, and answers 0.88 of the way
from the book before both steps to the book after both. Mixing from the
pre-step book rather than from the head's answer keeps the total move from
the head inside the limit: part of the first step's departure is given back
and the second step's is taken, so the distance goes where the readings,
applied twice, agree it earns most. `strategy/index.js` changes in two
lines to call it. The only other change is `DEPARTURE` in `joint-step.js`,
40 -> 20: with two steps spending distance, halving the aversion to the
departure's own variance spreads that distance over more symbols instead of
concentrating it in the few the first step already moved.

Hypothesis: no new signal is needed; the readings are already good and the
book is systematically short of them because each credited step could only
move 0.10. A second application of the same optimiser is the next step of
the same climb, and it re-prices trades, risk and distance at the new book
rather than merely scaling the first departure up.

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample): candidate
Sharpe 19.72 vs head 19.05, delta +0.668 (SE 0.142), move 0.090 of the 0.10
limit, mean gross 0.730, turnover 0.0199/h (1.02x head), delta at doubled
costs +0.237, positive on both 16-path halves (+0.80/+0.50).

Ablation on the same samples: the second step alone at share 0.88 gains
+0.626 at move 0.087; `DEPARTURE` 20 alone gains +0.071 at move 0.010;
share 0.85 gains +0.549 at move 0.079 and share 0.90 gains +0.675 at move
0.093, so 0.88 is chosen for move margin, not for the sample maximum. On 64
paths of a simple generator of my own, fitted to the samples' drift, depth
and volatility structure (it chose no setting), the gain is +0.49 at move
0.063, +0.48/+0.49 on the two halves; on weaker-drift and stronger-drift
variants of that generator it is +0.21 and +0.11. The samples are in-sample
and several dozen variants were measured on them, so +0.668 flatters the
change; the margin is 5% of the head's Sharpe plus 4.65 standard errors,
and whether the true gain clears that is the open question. The reason to
send it is the mechanism: the last step is move-limited by construction,
and this is the same step taken once more.
