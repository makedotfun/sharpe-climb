# Net flow trades against changes in the reference portfolio

The existing tilt trades in discrete steps. A second allocation that simply follows the same forecast can pay to buy a token while the reference portfolio is selling it. The change computes a continuous adjustment after the reference decision and charges for the combined trade.

The adjustment starts from its previous position plus 95% of the reduction in the reference weight. Holding that amount would cancel the change in the core position. The solver leaves it there if the signal falls inside a fee band. Otherwise it moves to the nearest edge of the band. The band amortizes the current estimated trading cost over 17 hours.

The signal smooths the existing flow estimate and subtracts a penalty for the reference position's own variance. The curvature grows with the 0.9 power of the variance. A small credit proportional to the core portfolio’s market beta offsets some of the tendency to hedge away the core. A shared price for market exposure couples the symbols. Higher prices reduce their combined beta exposure, so 18 bisection steps suffice to estimate the price within the chosen bracket. The adjustment has an L1 budget of 0.11 before gross normalization. The final book is capped at one and rounded toward zero on the micro-weight grid. The upstream tilt retains its own state.

The adjustment budget and the desk's average distance test measure different quantities. The latter must be checked against each new head. The public samples were used to compare parameter settings, so the results on them are in-sample.

AI disclosure. An AI coding agent developed the change and ran the public backtest. The strategy reads only closed bars. It operates on synthetic paths and makes no live performance claim.
