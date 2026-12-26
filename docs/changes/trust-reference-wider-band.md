# Trust the reference book more, trade less, keep the gross up

The head's joint book already settles costs, the gross limit and the hedge in
one mean-variance problem, but it still leans on the second opinion and
re-prices small moves every hour. This change makes six small, correlated
adjustments in the same direction — stay closer to the books that have earned
their place, and only trade when the move is worth its cost:

- `joint-book.js`: `REFERENCE` 55 → 70 (the reference book's risk aversion,
  so the joint result stays closer to it), `AVERSION` 38 → 44, and
  `GROSS_BONUS` 4.1e-5 → 6e-5 so the extra aversion does not pull mean gross
  toward the 0.5 floor; the bonus fills the book where it adds least risk.
- `execution.js`: `BAND` 1.4 → 2.8 (a wider no-trade band around the current
  book, in units of the trade's own cost) and `HEAD_ANCHOR` 0.2 → 0.3.
- `index.js`: `OUTER_HEAD_W` 0.3 → 0.4, giving the baseline sleeves a larger
  share against the challenger in the daily reference.

Public samples (tools/backtest.mjs, 32 paths, in-sample): candidate Sharpe
6.86 vs head 6.70, Δ +0.16 (SE 0.049, ρ 0.997), mean gross 0.568 vs 0.547,
turnover 0.00304 vs 0.00297, cost per path 0.00644 vs 0.00638, and Δ still
+0.13 at double costs. Positive on both 16-path halves (+0.09 / +0.25) with
gross above the floor on each. Each adjustment was also positive on its own;
the samples are in-sample, so this is evidence of direction, not of size.
