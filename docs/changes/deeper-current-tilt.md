# Let the depth-current tilt move the book further, more carefully

The head's last step (`tilt.js`, fed by `flow.js`) moves the finished book at most 0.09 in summed
absolute weight towards the per-symbol currents read from pool depth and own returns. That cap was
the one-change limit against the previous head, not a measured optimum: the signal was still
paying at the cap. This change takes the next step of the same signal:

- `REACH` 0.09 -> 0.16: the tilt may move the book further. Against the current head the book
  moves about 0.085 on the public samples, inside the 0.10 limit with room for the check's paths
  to differ.
- `AVERSION` 27 -> 48: at the larger size the greedy step prices the variance it adds more
  heavily, so the extra reach is spent on the strongest currents rather than on chasing every
  small drift; turnover stays near 1.12x the head's.
- `flow.js` `KEEP` time constant 36h -> 48h: the currents are filtered a little more slowly,
  which at the larger size cuts noise-chasing trades; the depth reading and the hidden-state
  filter share the constant, as before.

Public samples (`tools/backtest.mjs --head`, 32 paths): Sharpe 7.32 against the head's 6.58,
a paired gain of about +0.73 (SE about 0.22 on the samples), move 0.085, gain about +0.41 with
every cost doubled, positive on both even/odd halves of the samples. On synthetic markets of our
own (market factor plus per-symbol AR(1) currents partly visible in depth, across true time
constants 24-72h, strengths and depth shares) the same family of changes gained in most regimes.
