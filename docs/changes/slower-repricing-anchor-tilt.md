# Slower joint book, wider band, robust-stack constants

This revision trades less and shrinks the joint book toward the reference:
the joint-book hold horizon 67 -> 45 hours (a trade must earn its cost
sooner), risk aversion 38 -> 50, long-run variance weight 0.75 -> 0.5, and
the gross bonus 4.1e-5 -> 7.5e-5 so mean gross stays above the floor.
Around that it keeps the robust small-change stack from earlier rounds
(wider no-trade band, longer cost horizon, flatter drift-strength prior,
moderate anchor/reference/depth tilts) instead of the stronger
public-sample tuning of the previous attempt.

Public-sample backtest (32 paths, in-sample): Sharpe 7.13 vs head 6.70,
delta +0.428, phase-shifted mean +0.328 (worst phase +0.265), weaker half
+0.320, sign-mirror +0.326, double-cost delta +0.479, mean gross 0.517,
turnover 0.0026/h, peek ic_hour 0.011. These are in-sample figures; the
first attempt's similar figures did not reproduce on the check's paths.
