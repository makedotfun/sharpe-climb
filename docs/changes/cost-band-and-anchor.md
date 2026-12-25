# Trade less on small repricings, and weight the anchor book more

Three small, cost-side changes, each aimed at not paying full trading costs for small or short-lived
adjustments:

- `strategy/execution.js`: the hourly execution deadband widens from 1.4x to 2.1x the per-symbol cost
    estimate, so repricings smaller than about twice their own trading cost are held instead of traded.
- `strategy/challenger.js`: the challenger QP's base cost multiplier doubles from 0.08 to 0.16, so the
    daily challenger book only moves where the expected drift clears a higher cost hurdle.
- `strategy/index.js`: the anchor book's share of the baseline blend rises from 0.35 to 0.45. The anchor
  sleeve rebalances daily with costs inside its objective; giving it more weight and the faster primary
  sleeve less reduces churn for the same gross.

Public samples (tools/backtest.mjs, 32 paths, in-sample): Sharpe 6.83 against the head's 6.70
(delta about +0.13, path-cluster SE about 0.06, return correlation about 0.997), mean gross 0.539
against 0.547, turnover about 0.98x the head, and the delta stays positive (about +0.14) at double
costs. Each leg was also positive on its own on the samples. This is in-sample evidence only; the
economic claim is the narrower one that small repricings rarely earn back twice their trading cost, in
any regime.
