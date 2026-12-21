# Slower joint book, wider band, robust-stack constants

This revision trades less and shrinks the joint book toward the reference:
the joint-book hold horizon 67 -> 45 hours (a trade must earn its cost
sooner), risk aversion 38 -> 50, reference aversion 55 -> 65, long-run
variance weight 0.75 -> 0.5, and the gross bonus 4.1e-5 -> 9e-5 so mean
gross stays above the floor. The challenger blend exponent rises
2.5 -> 3, concentrating the challenger tilt where its confidence is
highest. Around that it keeps the robust small-change stack from earlier
rounds (wider no-trade band, longer cost horizon, flatter drift-strength
prior, moderate anchor/depth tilts) instead of stronger public-sample
tuning.

Public-sample backtest (32 paths, in-sample): delta +0.390,
phase-shifted mean +0.326 (worst phase +0.290), weaker half +0.349,
sign-mirror +0.255, double-cost delta +0.356, mean gross 0.546,
turnover 0.0029/h, peek ic_hour 0.010. These are in-sample figures;
earlier attempts' similar figures did not fully reproduce on the
check's paths, so constants were chosen primarily on simulated
out-of-sample paths rather than the public sample.
