# Let the final steps price whole-book risk higher, and distance lower

The last two steps (`tide-step.js`, then `joint-step.js`) each lean the
finished book towards the drift readings. Both price the variance of the
whole book, and the joint step also prices distance from the answer before
it. On the public samples those prices look too low on risk and too high
on distance: the book that comes out carries more variance than the drifts
pay for, and the distance price stops the joint step short of the book its
own readings justify.

Four constants, two files:

- `tide-step.js`: `AVERSION` 110 -> 185 (whole-book variance).
- `joint-step.js`: `AVERSION` 190 -> 240 (whole-book variance),
  `AWAY` 0.000227 -> 0.00011 (price per unit of distance),
  `PACE` 0.0955 -> 0.10 (the pace the distance budget is spent at).

Hypothesis: the drift readings are good but the final book is over-sized
for them, especially in restless hours. Raising the whole-book risk price
in both final steps cuts gross where variance is dear; halving the
distance price lets the joint step actually reach the lower-risk book
instead of staying near the answer it was handed. Turnover falls, so the
gain is not bought with trades.

Public-sample backtest (tools/backtest.mjs, 32 paths, in-sample):
candidate Sharpe 19.69 vs head 19.05, delta +0.640 (SE 0.130),
move 0.0904 (limit 0.10), mean gross 0.707, turnover 0.0190/h
(0.97x head), double-cost delta +0.242, peek ic_hour -0.005,
deterministic, floors pass.

Ablation on the same samples (each alone): tide-step AVERSION 170
+0.161; joint-step AVERSION 280 +0.163; joint-step AWAY halved +0.253;
PACE 0.11 +0.143. The directions agree on both 16-path halves and the
combined change is positive on all four 8-path quarters
(+0.48/+0.86/+0.44/+0.70), on 24 of 32 paths, and under path bootstrap
(5th percentile +0.43). Neighbouring values behave smoothly rather than
as a spike (e.g. PACE 0.1025 +0.649 at move 0.093; tide AVERSION 175
with PACE 0.1025 +0.541 at move 0.090).

Honest caveat: the samples are in-sample and several dozen variants were
measured on them, so +0.640 flatters the change. The margin on the
samples is 0.952 (5% of the head's sample Sharpe) plus 4.65 SE, which
this does not clear there; whether it clears on the check's paths, where
the head scores far lower and so does the margin, is the open question.
The reason to send it is the mechanism, not the sample number: two
independent final steps both under-price the same whole-book variance,
and the distance price binds before the risk price does.
