# Remember drift less, charge trading more, trust the reference a little more

The head's drift posterior remembers old hours far longer than the
phases last, its challenger QP undercharges trading costs, and the
joint book leans a little too hard on its own forecast opinion
against the reference sleeves. This change rebalances all three,
with no structural change beyond one precision weighting:

- `strategy/drift-phases.js`: `FADING` 0.0005 -> 0.0015, so an old
  hour's say about today's drift decays about three times faster.
- `strategy/trend-level.js`: `TRUST` 0.025 -> 0.06, handing more
  of each hour's phase evidence to the drift phases.
- `strategy/challenger.js`: `CM_BASE` 0.08 -> 0.14 and
  `CM_ADAP` 0.15 -> 0, a higher and steadier cost charge in the
  challenger QP.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 65 and `AVERSION`
  38 -> 40; the reference weight is scaled by the forecast's
  information-ratio norm (strong forecast, lean on it; weak
  forecast, lean on the reference), `GROSS_BONUS` 4.1e-5 -> 5.0e-5
  and `LONG_RUN` 0.75 -> 0.9, so the variance outlook leans on
  its long-run level.
- `strategy/index.js`: `ANCHOR_W` 0.35 -> 0.5 (the slower,
  depth-aware anchor sleeve takes an even share of the baseline
  blend), `ANCHOR_MOM` 0.2 -> 0.1, `PRIM_GAMMA` 11.6 -> 17 and
  `OUTER_HEAD_W` 0.3 -> 0.5.

Evidence. On the 32 public samples the paired gain is about +0.27
annualised Sharpe (even/odd halves +0.20/+0.35, mirrored paths
+0.23, clock-shifted +0.11/+0.19), gross 0.55, turnover 0.96x the
head's, still about +0.26 at twice the trading costs, and the book
stays highly correlated with the head's (rho about 0.993): a
steadier version of the same book, not a new strategy. On fresh
paths from a generator of our own the gain stays positive both
with the learnable patterns on (about +0.03) and off (about
+0.05). Each piece was kept only where it helped on both sample
halves and under the mirrored transform, and stronger versions
that only helped the samples were turned down.
