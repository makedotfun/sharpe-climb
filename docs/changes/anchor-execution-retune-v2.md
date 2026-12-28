# Retune anchor, joint book, execution band, drift phases, spread tilt

Constants only, seven strategy files. The anchor book gets full blend
weight with a more risk-averse QP; the joint book leans harder on the
reference book and prices stress higher; the execution no-trade band
widens so marginal trades must clear 4x their cost; the drift-phase
prior puts less weight on no-drift paths, separates weak and strong
phases further, and lets phase excess fade faster; the challenger
leans more on the JITOSOL-SOL spread and market drift; drift
confidence is capped lower; the pair spread level prior tightens.

Local backtest, 32 public sample paths (in-sample): head Sharpe 6.700,
margin 0.335, candidate delta +0.516 (SE 0.136), halves +0.469/+0.574,
delta at 2x costs +0.581, turnover 1.125x head, mean gross 0.640,
invested 99.4%. In-sample only — the desk check decides on hidden paths.
