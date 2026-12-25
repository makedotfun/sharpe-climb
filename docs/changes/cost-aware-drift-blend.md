# Cheaper execution, slower drift, more drift sleeve

The head's drift sleeve is the stronger book and the weekly momentum sleeve
barely pays for itself, so this change moves the gross toward the drift
sleeve, lets the drift estimate run slower, and spends less on execution
churn. Nothing structural changes: same sleeves, same QP, same joint book.

- `strategy/index.js`: the momentum sleeve's share goes to zero
  (`ANCHOR_MOM` 0.2 to 0, `PRIM_MOM` 0.06 to 0); the anchor/primary split
  moves from 35/65 to 50/50 (`ANCHOR_W`); the challenger's share of the
  reference book rises (`OUTER_HEAD_W` 0.3 to 0.6); the primary QP's risk
  aversion now divides by the square root of the drift confidence instead of
  the confidence itself, so a low-confidence day damps the sleeve less
  abruptly.
- `strategy/drift.js`: the drift estimate's half-life doubles, 144h to 288h,
  so the slow drift the sleeves trade is read over a longer prefix.
- `strategy/execution.js`: the deadband widens (`BAND` 1.4 to 3.5 cost
  units), the JITOSOL/SOL variance multiplier goes to 1.0 (`JS_MULT`), and
  the synchronous risk aversion falls (`SYNC_GAMMA` 22.5 to 18).
- `strategy/challenger.js`: the challenger QP's risk aversion falls
  (`CHAL_GAMMA` 3.5 to 2.5).

Local backtest (`tools/backtest.mjs`, 32 public sample paths, in-sample:
a number here proves nothing, the check decides on fresh paths):

- candidate Sharpe 6.99 vs head 6.70, gain +0.29 at return correlation 0.992
- first 16 paths +0.28, second 16 paths +0.30 (both halves positive)
- gain at double costs +0.31, turnover 1.02x the head's, floors pass
  (mean gross 0.58, invested 99%+)
- peek signature ic_hour 0.007-0.009, far below the 0.15 tripwire
