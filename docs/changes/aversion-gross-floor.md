# Aversion + gross-floor repair

Attempt 3 was refused on the mean-gross floor (hidden 0.4795 < 0.5), so this revision trades some aversion for gross: AVERSION 38→42 (was 50), GROSS_BONUS 4.1e-5→5.5e-5, STRESS_AVERSION 1.3→1.075, MOM_DAMP 0.55→0.7.

Public 32-path backtest: delta +0.091 (SE 0.053, rho 0.9982), mean gross 0.570, 2x-cost delta +0.076, wins 25/32.
