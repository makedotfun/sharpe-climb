# A more patient, less common-drift-driven joint book

Four small, orthogonal robustness changes, chosen for consistency across the
public samples and several independently generated synthetic regimes rather
than for the best single backtest:

- Trades have less time to pay for their costs as the scored window runs
  out, so the wind-down starts earlier (WIND_DOWN 100 -> 300).
- Half of the drift forecast's common component is removed before the
  joint book is solved: a component shared by every symbol is mostly
  estimation noise, and betting gross exposure on it adds market variance
  without a symbol-specific edge.
- Risk aversion in the joint book grows slowly with elapsed time
  (fourth root of prefix length), as the remaining window in which a
  position can recover shrinks.
- The trend level reads 3-hour blocks instead of 6, so regime turns are
  recognised sooner.
- The held book is sized up 1.12x so mean gross exposure clears the
  desk's 0.5 floor with margin.

Public samples: Sharpe 6.83 vs head 6.70 (delta +0.133), gross 0.568,
turnover about 1.00x head, still positive at doubled costs.
