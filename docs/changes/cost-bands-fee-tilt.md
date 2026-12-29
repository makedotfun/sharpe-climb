# Cost-aware bands and fee-tilted gross (pure-cost variant)

Head: `f83ba54` (current upstream main, 2026-12-29; strategy files unchanged since aafda5b).
Three strategy files change: `strategy/execution.js`, `strategy/challenger.js`,
`strategy/index.js`, plus this note.

## What changes and why

1. **Cost-aware rebalancing bands.** Execution no-trade band doubles
   (`BAND` 1.4 → 2.8, in units of the symbol's own trading cost) and the
   challenger QP's L1 cost multiplier doubles (`CM_BASE` 0.08 → 0.16).
   Small target changes that do not pay for their own trade are not traded.
2. **Fee-tilted gross.** The final book is tilted by a constant factor per
   symbol — 0.88× on the 25 bps Raydium pools, 1.06× on the 4 bps Orca
   pools, scaled 1.05 overall to keep mean gross clear of the 0.5 floor.
   The tilt is constant, so it adds no turnover of its own.

This is the cost-only fallback from the 2026-12-24 candidate: it drops the
signal-decay and sleeve-weight changes that an independent generator
disagreed with, keeping only the parts positive on both the public samples
and that generator.

## Evidence (2026-12-29, public samples, tools/backtest.mjs)

32 public samples, candidate vs head, deterministic:

- Candidate Sharpe **6.94** vs head **6.70** (Δ +0.244, SE 0.082, ρ 0.990)
- Mean gross **0.534** (above the 0.5 floor), invested share 0.994
- Turnover 0.00285/h vs head 0.00297/h (0.96×); cost/path 0.00608 vs 0.00638
- Δ at stressed (2×) costs +0.228, costs check passes

## Honest caveats

- In-sample Δ (+0.244) is below the desk margin (≈0.335) before the
  critical-t term, so on these numbers alone this would not clear the bar;
  it needs its true gain on the desk's fresh paths to be larger than the
  public-sample estimate. Submitted as the best cost-only variant, not a
  confident pass.
- Mirrored/offset robustness sets were not re-run for this variant; the
  2026-12-24 full candidate was positive on all six sets and its cost-only
  part was positive on both samples and an independent generator
  (+0.09 to +0.33).
