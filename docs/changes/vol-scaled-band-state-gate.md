# Volatility-scaled no-trade charge, state-gated sleeve blend, fresher reference

The head rebuilds its reference book once a day, charges every leg the same
no-trade band per unit of cost in the joint book, and blends the anchor and
challenger sleeves at fixed weights whatever the volatility state. This
change, on top of the tuning already in the tree:

- **Volatility-scaled turnover charge (`strategy/joint-book.js`).** The joint
  book's L1 charge per leg is scaled by `sqrt(idio_i / mean idio)`: a
  high-volatility leg must clear a wider no-trade band before it trades, a
  quiet leg a narrower one, at the same average charge. `HOLD` drops from 67
  to 40 (trades must earn their cost sooner), `REFERENCE` rises 55 to 90 and
  `AVERSION` 38 to 55, so the joint book trades less often, stays closer to
  the reference, and fills gross only where it adds least risk. In stress the
  hold discount is gentler (`STRESS_HOLD` 0.28 to 0.4: stressed books still
  have to earn their cost), and the end-of-window wind-down starts earlier
  (`WIND_DOWN` 100 to 200 hours), so late trades have longer to pay.
- **State-gated sleeve blend (`strategy/index.js`).** The anchor/challenger
  blend weight follows the mean fast/slow variance ratio with two coarse
  thresholds: above 1.5 the anchor reference takes 0.5 of the blend, below
  1.1 it takes 0.2, otherwise the usual 0.3. The reference QP also runs
  every 8 hours instead of daily, the anchor sleeve takes the whole baseline
  book (`ANCHOR_W` 1.0, momentum share 0.3), and its QP is more risk-averse
  and more cost-aware (`ANCHOR_GAMMA` 17, `COST_MULT` 0.15).
- **Challenger and anchor (`strategy/challenger.js`, `strategy/anchor.js`).**
  Lower challenger risk aversion (`CHAL_GAMMA` 2.5), a weaker market-drift
  tilt (`MKT_DRIFT_GAIN` 0.3), and a faster anchor drift decay (half-life
  96h instead of 144h), so the anchor sleeve follows fresher residual drift.
- **Faster drift forgetting (`strategy/drift-phases.js`).** `FADING` doubles
  to 0.001 per hour (half-life about 700 hours): hours older than the scored
  window say less about today's drift, which itself fades over months.

Evidence (public samples, `tools/backtest.mjs`, 32 paths, in-sample):
candidate Sharpe 7.18 against the head's 6.70, Δ̂ +0.48, SE 0.09, margin
0.34, t +1.6 on 32 paths; mean gross 0.53, turnover 0.91x the head's, Δ̂ at
double costs +0.52. The same change is positive on the samples started 48
and 120 hours later (+0.33 / +0.13), on sign-mirrored samples (+0.55), and
on both 16-path halves (+0.46 / +0.51). Parameter neighbours
(QP every 6–12h, `HOLD` 35–45, `REFERENCE` 65–100, gate thresholds
1.3–1.5) keep most of the gain, so the settings sit on a plateau rather
than a spike. A bootstrap resampling the 32 paths into 256-path checks
accepts a little over half the time; that resample understates prior
diversity, so the true pass chance is lower. This is not yet a confident
pass.
