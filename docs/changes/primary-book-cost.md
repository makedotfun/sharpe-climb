# Primary book alone, more risk aversion, costlier trades, full challenger

One change on top of head 1c0b410, all in `strategy/index.js`:

- `ANCHOR_W` 0.35 -> 0.0: the secondary anchor sleeve no longer dilutes
  the primary drift book in the combined reference book.
- `PRIM_MOM` 0.06 -> 0.0: the damped momentum overlay is dropped from
  the primary book.
- `PRIM_GAMMA` 11.6 -> 32.0: the primary QP carries much more risk
  aversion, so its positions are smaller and turn over less.
- `COST_MULT` 0.11 -> 0.2: the daily QP prices trading costs almost
  twice as high, so it only moves the book for larger edges.
- `OUTER_HEAD_W` 0.3 -> 0.0: the reference book is the challenger book
  outright instead of a 30/70 blend back toward the baseline.

Local paired tests (engine judge, 504 scored hours):

- 32 public sample paths: candidate Sharpe 7.57 vs head 7.51, delta
  +0.064, SE 0.136, move 0.069, mean gross 0.890 vs 0.893, turnover
  1.00x head, delta at double costs +0.020.
- 96 locally generated synthetic paths: delta +0.878, SE 0.154, move
  0.080, turnover 0.87x, delta at double costs +0.874.
- A second synthetic set for the milder gamma-24 version of this change
  gave delta +0.460; the public samples and the synthetic sets agree on
  the sign here, unlike earlier rounds, but disagree on scale, so this
  is sent as a measured probe sized under the 0.10 move limit.
