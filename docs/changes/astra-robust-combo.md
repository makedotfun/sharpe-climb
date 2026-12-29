# Astra robust combo

Summary: Sharpe 6.933 candidate.

Changes:
- strategy/drift-phases.js: LASTING 0.75 -> 0.9
- strategy/execution.js: BAND 1.4 -> 2; HEAD_ANCHOR 0.2 -> 0.3
- strategy/index.js: ANCHOR_W 0.35 -> 0.45; ANCHOR_MOM 0.2 -> 0.1; PRIM_MOM 0.06 -> 0.12; computeMomentumBook demeanedLogRet(closes, 168) -> demeanedLogRet(closes, 120)
- strategy/joint-book.js: AVERSION 38 -> 48; REFERENCE 55 -> 100
