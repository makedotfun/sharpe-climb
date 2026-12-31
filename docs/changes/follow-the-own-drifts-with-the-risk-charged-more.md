# Follow the own drifts a little further, with the risk charged a little more

The last steps of every hour, `lean.js` and after it `both-drifts.js`, take the symbols' own drifts from `own-drift.js` and
lean the answer towards them, each inside the limit on how far one change may move the book. Their settings came in one at a
time and were chosen to fit that limit. On the public samples they still pay a little further, so this change moves five
constants and adds no line of code and no file.

- `lean.js`: `RATE` 0.00325 to 0.0026 lowers the return asked of a unit of distance from the answer before, so a drift that
  clearly outweighs its trade is followed a little further; `FARTHEST` 0.4 to 0.5 lets a strong drift pull the book a little
  further from that answer.
- `both-drifts.js`: `AWAY` 0.00023 to 0.00018 is the same price in the step after it.
- `own-drift.js`: `LONG_RUN` 0.75 to 0.36 lets the present level of volatility count for more, against the long-run one, in
  the variance ahead; `OWN_AHEAD` 1.38 to 1.72 (before its first-step term) charges the own part of every symbol about a
  quarter more variance ahead, so the two steps that go further also weigh the risk of that distance more.

What was measured, against the head this was made from:

- the 32 public samples, each also shifted by 48, 96 and 144 hours (128 versions): Sharpe 15.83 for the head and
  16.38 for this change, a gain of 0.55 (SE 0.07), positive in 4/4 shifts and on 26/32 of the
  samples;
- the book moves 0.070 against the head's; the change trades 1.02 times as much as the head and still gains
  0.27 with every cost doubled;
- mean gross 0.82; two runs of the change answer alike.

The constants were chosen on these samples, so the gain there flatters the change; the number to trust is the check's.
