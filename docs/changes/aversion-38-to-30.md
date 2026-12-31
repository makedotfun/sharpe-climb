# Lower AVERSION 38 -> 30: more book size without more gross-bonus trading

Baseline: head, current main. Dead families: ANCHOR_W, BAND, STRESS_HOLD,
momentum sign/frequency, GROSS_BONUS single-knob (5.1e-5 double-cost
delta -0.038, 6.0e-5 double-cost delta -0.0614).

Change: only AVERSION in strategy/joint-book.js, 38 -> 30.
GROSS_BONUS stays 4.1e-5. REFERENCE stays 55. HOLD stays 67.
ANCHOR_W stays 0.35. BAND stays 1.4. STRESS_HOLD stays 0.28.
Nothing else changes.

Why AVERSION and not GROSS_BONUS: raising GROSS_BONUS lifted gross by
paying more trading reward, which turned double-cost delta negative.
Lowering AVERSION changes the risk penalty on the book as a whole; it
can raise gross without the same per-trade gross-bonus incentive. PR #29
used AVERSION 38 -> 30 and reported gross 0.583 with double-cost delta
+0.312 (as part of a multi-knob set); PR #44 and PR #13 show that
AVERSION 38 -> 32 alone only restores gross to head level (0.5466), and
needed HOLD 67 -> 60 to reach 0.562. So 38 -> 30 is the nearest
single-knob value with a credible path to gross >= 0.56.

Local measurements (32 public paths, reference only):
- head: gross 0.547, invested 99.4%, Sharpe 6.70.
- AVERSION 30: gross 0.578, invested 99.4%, Sharpe 6.73,
  public delta +0.027 (SE 0.046), double-cost delta +0.048,
  turnover 1.054x head, peek ic_hour -0.004, floors pass.

Hard gates before push (both must pass, and both do locally):
- local mean gross >= 0.56 (measured 0.578);
- double-cost delta > 0 (measured +0.048);
plus invested >= 50% (99.4%) and peek ic_hour not significant (-0.004).
Turnover <= 1.15x head is a soft diagnostic (measured 1.054x).

Official decision rule:
- gross < 0.5: stop immediately.
- official Delta-hat < 0.05: stop AVERSION single-knob family.
- 0.05 <= Delta-hat < 0.15 and double-cost delta > 0: next single knob
  REFERENCE 55 -> 60, keeping AVERSION 30.
- Delta-hat >= 0.15 and double-cost delta > 0: continue AVERSION ladder,
  one value at a time.
