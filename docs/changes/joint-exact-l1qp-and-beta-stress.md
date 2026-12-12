# Residual-Vol Beta-Neutral Drift, Pure Pair Hedge, and Proximal Exact L1-QP Challenger

## Summary

This change pairs the existing baseline (`556d5d6`) with a causal challenger sleeve solved by an exact Lagrangian dual L1-cost / asymmetric L2-damped quadratic program (`solveL1QPExact`), anchored in the covariance metric (`ANC_LAMBDA = 2.0`) to the untouched baseline sleeves (`anchor.js`, `drift.js`, `risk.js`, `universe.js` remain unmodified).

## Key Structural Changes

1. **Exact Lagrangian Dual L1-QP Solver (`strategy/optimizer.js`)**:
   - Adds `solveL1QPExact`, replacing iterative radial gross rescaling (`projectGross`) with bisection on the exact L1 gross-cap multiplier `lam >= 0` while preserving exact KKT no-trade deadzones under full-covariance asymmetric L2 transition damping.
2. **Residual-Variance Student-t Beta-Residual Drift & 96h Pair Tracker (`strategy/challenger-state.js`)**:
   - Estimates cross-sectional beta-residual slow drift weighted by each asset's own causal fast/slow residual variance (`stepVolPair` on clipped residuals, `vrLag = max(vResSlow, vResFast)`) rather than overriding residual precision with total-return variance spikes or market-move downweighting.
   - Tracks a causal 240h jump-filtered structural correlation matrix (`cov240`), a beta-neutral long-memory shadow persistence signal (`bShPnl`, decay `0.9985`), a gated market-factor drift tracker, and a 96h-EMA `JITOSOL - SOL` log-spread reversion tracker (`emaSp96`, `spPnl96`).
3. **Pure `JITOSOL - SOL` Pair Hedge, Higher Structural Correlation Weight, and De-Double-Damped Proximal L1-QP (`strategy/challenger.js`)**:
   - Fixes the `JITOSOL - SOL` spread hedge leg to a pure zero-sum pair (`+0.5` `JITOSOL` / `-0.5` `SOL`) at `SP_HL = 96h` instead of leaking the offsetting leg uniformly across unrelated symbols.
   - Blends 80% 240h structural correlation (`CORR240_W = 0.80`) into the stress-beta PSD covariance matrix (`mv * beta * beta' + diagMv * beta^1.2`).
   - Raises covariance-metric proximal anchoring (`ANC_LAMBDA = 2.0`) while removing triple turnover over-damping inside the QP (`CM_BASE = 0.08`, `CM_ADAP = 0.15`), followed by the conviction-adaptive, cost-scaled soft deadband (`applyAdaptiveBand`) on the 50/50 blended book.
4. **Equal-Gross Calibration without Post-Hoc Scaling (`strategy/index.js`)**:
   - Keeps `anchor.js`, `drift.js`, `risk.js`, and `universe.js` untouched from `556d5d6`, removes flat post-deadband rescaling (`POST_SCALE = 1.0`), and calibrates `ANCHOR_GAMMA = 12.2`, `PRIM_GAMMA = 11.6`, and `CHAL_GAMMA = 3.5` to maintain safe cross-path gross exposure (`>= 0.50` floor with comfortable margin) without inflating bad-path variance.

## Files Modified / Added

- `strategy/index.js`
- `strategy/optimizer.js`
- `strategy/challenger.js`
- `strategy/challenger-state.js`
- `docs/changes/joint-exact-l1qp-and-beta-stress.md`
