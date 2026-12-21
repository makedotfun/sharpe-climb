# Anchor share, execution band, overshoot damping, and prior recalibration

## What changes

- `strategy/index.js`: `ANCHOR_W` 0.35 → 0.65 (more weight on the anchor residual-drift book),
  `OUTER_HEAD_W` 0.3 → 0.15 and `RAW_HEAD_W` 0.5 → 0.7 (reference blend leans on the raw
  challenger/head mix rather than the outer blend), `QP_CAP` 1.0 → 1.3 (the daily QP book may
  concentrate a little more before the cap binds).
- `strategy/execution.js`: `BAND` 1.4 → 3.5 (wider no-trade band; fewer, larger trades).
- `strategy/joint-book.js`: `REFERENCE` 55 → 75 (the joint book stays closer to the
  reference) and `AVERSION` 38 → 37. An earlier head of this PR used `AVERSION` 48; the desk
  check refused it on the exposure floor (mean gross 0.4927 < 0.5 on its scored paths, public
  samples 0.532), so aversion is lowered instead to size positions up: public mean gross
  0.572 at essentially unchanged public Sharpe.
- `strategy/drift.js`: recent-overshoot damping. A 24h EMA of each symbol's hourly return is
  tracked (`emaRet`), and the drift alpha subtracts `0.3 * nu * tanh(emaRet * 24 / denom)`:
  after a symbol has already run over the last day, the slow-drift signal is trimmed instead of
  chasing the last move. Cross-sectional evidence on the public samples: the 24h move
  orthogonalised against the slow drift has negative conditional IC (overshoot), while the slow
  drift itself continues.
- `strategy/trend-level.js`: `TRUST` 0.025 → 0.05 (trend-level log-odds update faster).
- `strategy/drift-phases.js`: `NO_DRIFT` 0.25 → 0.1 and `FADING` 0.0005 → 0.001 (the drift
  prior puts less mass on "no drift at all" and lets old hours fade twice as fast, so the
  posterior tracks the current drift phase sooner).

## Why

The public samples show drift continuation dominating any fair-value reversion at every
horizon, with a small one-day overshoot on top. The head already harvests the slow drift;
the remaining gains are in (a) not chasing the last day's move, (b) trading less often
(wider band, closer reference anchoring), and (c) priors that adapt faster
to the current drift/trend phase instead of shrinking toward "no pattern".

## Local validation (32 public samples, paired vs head aafda5b)

- Public: ΔSharpe +0.385, candidate Sharpe ≈ 7.09 vs head 6.70, mean gross 0.572,
  invested 99.4%, turnover ratio 1.000, double-cost Δ +0.415, peek ic_hour 0.010.
- Robustness transforms of the same samples (measured on the AVERSION 48 head; the
  AVERSION 37 change is a near-pure position-size scaling, public Sharpe 7.086 → 7.085) (rotate 24/72/168h, phase +6/+12h, mirror,
  mirror+rotate48): Δ = +0.176 / +0.043 / −0.061 / +0.168 / +0.251 / +0.391 / +0.115,
  mean over all eight sets +0.184 (previous candidate: +0.106, public +0.244).
- Dose checks: QP_CAP 1.15/1.3/1.6/2.0 and AVERSION 37/38/42/45/48/52 are all in a flat Sharpe region (gross rises as aversion falls);
  overshoot coefficient 0.2/0.3/0.4 likewise. No single parameter carries the gain.
