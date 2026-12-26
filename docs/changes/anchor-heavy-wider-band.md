# Anchor-heavy blend, wider execution band, closer to the reference book

Parameter adjustments:

- `strategy/execution.js`: `BAND` 1.4 -> 2.8 (wider execution band)
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.8, `ANCHOR_MOM` 0.2 -> 0.1, `OUTER_HEAD_W` 0.3 -> 0.45, `RAW_HEAD_W` 0.5 -> 0.7 (anchor-heavy blend)
- `strategy/joint-book.js`: `REFERENCE` 55 -> 85 (closer to the reference book)

Backtest Sharpe: 6.70 -> 6.96 (delta +0.26).
