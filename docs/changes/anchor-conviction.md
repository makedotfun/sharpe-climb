# Let the anchor sleeve carry the book, with more conviction in the joint book

The head blends its anchor sleeve at 35% against the primary drift sleeve,
then damps the result again in the joint book (risk aversion 38 against a
reference weight of 55) and in execution. On the public samples the anchor
sleeve is the stronger of the two, and the layered damping leaves mean gross
at 0.55, barely above the 0.5 floor, so good drift estimates are traded at
half size.

This change only retunes constants, no new logic:

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 1.0 (the reference book is the
  anchor sleeve), `ANCHOR_GAMMA` 12.2 -> 20, `RAW_HEAD_W` 0.5 -> 0.25.
- `strategy/joint-book.js`: `AVERSION` 38 -> 10, `REFERENCE` 55 -> 110
  (trust the reference book more, fear its variance less),
  `GROSS_BONUS` 4.1e-5 -> 6e-5.
- `strategy/challenger.js`: `CHAL_GAMMA` 3.5 -> 2.5, `CM_BASE` 0.08 -> 0.16
  (a more convinced challenger that still pays its trading costs).
- `strategy/execution.js`: `BAND` 1.4 -> 2.1 (fewer, larger steps).

Public samples (tools/backtest.mjs, 32 paths, in-sample): candidate Sharpe
7.22 against head 6.70, delta +0.52 (SE 0.145, rho 0.983), positive on both
16-path halves (+0.47 / +0.59), delta at double costs +0.60, mean gross
0.654, invested 99.6%, turnover 0.0032/h against the head's 0.0030/h.
