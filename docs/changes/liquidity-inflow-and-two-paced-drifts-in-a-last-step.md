# A last step that adds a liquidity reading, two drift paces and a range-based variance

`joint-step.js` ends the hour by weighing one book against three readings of the symbols' own drifts. All three come from
the same few signals, so what they agree on is what is left to earn there. This change adds one more step after it,
`lp-step.js`, that takes that answer and moves it a little further, using four readings the chain does not have yet. Each one
is made from closed bars only.

- **Two drift paces** (`dual-har.js`). The first reads the depth of each pool against its own running level, and the part of
  the return that the depth does not explain, through a few models of different strength that are weighed by how well each has
  forecast lately, with a memory of about 42 hours. The second follows how narrow each hour's range was against the group's,
  with a memory of about 18 hours, and is scored on what the first leaves over.
- **A variance that follows the range** (`dual-har.js`). The variance of each symbol is multiplied by how wide the last hour
  was, and the averages of the last 6 and the last 24 hours, against the average of the last 120 hours, measured from open,
  high, low and close (Garman-Klass and Rogers-Satchell) and not from the close alone.
- **The inflow of liquidity over 72 hours** (`dual-har.js`). How much depth has come into each pool over the last 72 hours
  against the group, less half the return of the same hours. It is given a small weight.
- **The step itself** (`lp-step.js`). It blends the drifts the chain already reads (`tide.js`, `own-drift.js` now and one hour
  ahead, `currents.js` and the alpha of the tilt) with the readings above, takes out the part of the blend that follows the
  common market, damps a drift that points the same way as an unusually large jump of the last hour, and weighs one book against it with the
  same kind of charges as the step before: the risk, the risk of the departure from the answer before, the cost of each trade
  over 12 hours and a price on every unit of distance. The answer goes 0.8 of the way to that book.

`drift-tilt.js` gets one line (it hands on the alpha it already computes) and `index.js` calls the new step after
`joint-step.js`. Nothing else in the chain is changed.

What was measured, against the head this was made from (e161be0):

- the 32 public samples, each also shifted by 48, 96 and 144 hours and mirrored (256 versions): Sharpe 18.01 for the head
  and 19.13 for this change, a gain of 1.12 (SE 0.12), positive in 4/4 shifts and on 24/32 of the samples;
- the book moves 0.095 against the head's; the change trades 0.94 times as much as the head and still gains 0.81 with every
  cost doubled;
- mean gross 0.71 against the head's 0.77; two runs of the change answer alike; about 1.2 ms of cpu an hour here.

The priors of the new readings and the weights of the step were chosen on these samples, so the gain there flatters the
change; the number to trust is the check's. The weights were also moved one at a time around their chosen values and none of
them gained more than 0.03 by itself.
