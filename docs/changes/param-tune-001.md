# Parameter Tuning: ANCHOR_W, MOM_DAMP, ANCHOR_GAMMA, PRIM_MOM

## Summary

Fine-tunes four scalar parameters in `strategy/index.js` against the public sample backtest (`tools/backtest.mjs`, 32 paths):

- `ANCHOR_W`: 0.80 → 0.90 (give more weight to the reference/anchor sleeve)
- `MOM_DAMP`: 0.53 → 0.70 (heavier damping on the momentum book updates)
- `ANCHOR_GAMMA`: 11.8 → 12.0 (slightly higher anchor-side QP gamma)
- `PRIM_MOM`: 0.06 → 0.05 (lower primary momentum share within the book)

No structural changes to any module. All other files unchanged.

## Key Changes

1. **`strategy/index.js`**: Four `const` parameter value changes only.
2. **`docs/changes/param-tune-001.md`**: This entry.

## Public-Sample Backtest

```
tools/backtest.mjs --json (32 paths)
candidate Sharpe: 6.885
deterministic: true
floors pass: true
```

vs the seed head (main branch, pre-change): Sharpe 6.853.
