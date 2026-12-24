# D-AV18-GB55: anchor-only blend, wider band, joint forecast shrink

Variant D-AV18-GB55, rebased on current main with only allowed files
(`strategy/**/*.js`, `docs/changes/*.md`) after PR #11 was closed for
touching `DESK.json` / `README.md`.

## Changes

- `strategy/index.js`: `ANCHOR_W` 0.35 -> 1.0 (anchor-only blend).
- `strategy/execution.js`: `BAND` 1.4 -> 3.0 (wider execution band).
- `strategy/joint-book.js`: `AVERSION` 38 -> 18, `GROSS_BONUS`
  4.1e-5 -> 5.5e-5, and forecast mu halved
  (`0.5 * x + REFERENCE * implied[i]`).

## Evidence

Local backtest of this variant against current main: Sharpe delta
+0.279. Sealed score to be confirmed by the desk harness on this PR.
