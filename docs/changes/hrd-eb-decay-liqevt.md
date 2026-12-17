# hrD: EB challenger blend, reference decay, liquidity/event gate

Original change on head 314aa821: empirical-Bayes shrinkage of the challenger blend, a decaying reference weight with a floor, and liquidity/event-aware execution gating, with retuned no-drift/band/anchor parameters.

Local exact-engine checks (32 public paths): delta +0.0522, gross 0.5381. Independent synthetic 504h check: delta +0.1462, rho 0.9964, gross 0.5134, positive in 4/4 regime blocks, positive at double costs.
