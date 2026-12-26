# Higher challenger trade cost, tighter band, more covariance shrinkage

The head blends its anchor and primary sleeves 35/65, charges the challenger QP a low base trade cost, and lets the joint book sit close to an even share against the reference book. This change rebalances those weights together: the anchor sleeve (the slower, depth-aware opinion) carries most of the blend, trades are charged nearer their true cost so marginal rebalances are skipped, the adaptive band tightens, and the joint book follows the reference opinion more closely at lower risk aversion. Each knob alone is small; together they move the book toward the slower signal and away from churn.

- `ANCHOR_W` -> 0.8 (strategy/index.js)
- `CM_BASE` -> 0.18 (strategy/challenger.js)
- `BAND_BASE` -> 0.01 (strategy/challenger.js)
- `REFERENCE` -> 120 (strategy/joint-book.js)
- `AVERSION` -> 15 (strategy/joint-book.js)
- `COV_SHRINK` -> 0.45 (strategy/risk.js)

Evidence (in-sample, public samples): the 32 samples as published, mirrored, and started 6/12/18 hours later (8 sets of 32 paths, same engine) give four-set mean gain 0.320, worst set 0.298, original samples 0.300, double-cost gain 0.409. Mean gross stays above 0.6. These are the public prior's paths; the check's hidden prior may differ.
