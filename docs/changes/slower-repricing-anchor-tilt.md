# Slower repricing, wider band, depth-aware risk scaling

The head reprices its baseline sleeves daily, blends the anchor sleeve at 35%,
trades through a narrow execution band, and only mildly inflates a symbol's
risk when its pool depth falls below its own average. This change trades less,
leans harder on the slower sleeves, and avoids thin pools much more strongly —
the learnable patterns (slow drifts over weeks, the JITOSOL/SOL spread over
hours to days) reward patience, and price impact is paid per unit traded
against the pool's depth at the fill:

- `strategy/index.js`: baseline QP repricing every 30h instead of 24h
  (`QP_MS`), anchor sleeve weight 0.35 → 0.6 (`ANCHOR_W`), momentum damping
  0.55 → 0.75 (`MOM_DAMP`), outer head blend 0.3 → 0.45 (`OUTER_HEAD_W`).
- `strategy/execution.js`: no-trade band 1.4 → 4.0 (`BAND`), so small
  repricing deltas do not pay the venue fee; JITOSOL/SOL variance multiplier
  1.35 → 1.0 (`JS_MULT`); stressed reference weight 0.38 → 0.35
  (`REF_STRESS`).
- `strategy/risk.js`: depth-deviation risk scaling 2.5 → 7.5
  (`SYM_DEPTH_BETA`), so a symbol whose pool is thin versus its own average
  is treated as far riskier in both baseline covariance matrices.
- `strategy/joint-book.js`: reference-book aversion 55 → 90 (`REFERENCE`),
  keeping the joint book closer to the reference.
- `strategy/challenger.js`: challenger risk aversion 3.5 → 2.5
  (`CHAL_GAMMA`).
- `strategy/drift.js`: JITOSOL/SOL spread tilt 1.2 → 2.4 (`SP_TILT`).

Public samples (tools/backtest.mjs, 32 paths, in-sample): candidate Sharpe
7.29 vs head 6.70, Δ̂ +0.591 (SE 0.123, ρ 0.9855), positive on both
16-path halves (+0.52 / +0.62) and on sign-mirrored samples (+0.565).
Turnover 0.97× the head's, Δ̂ at double costs +0.647, mean gross 0.552,
peek signature 0.008. Deterministic across repeat runs.
