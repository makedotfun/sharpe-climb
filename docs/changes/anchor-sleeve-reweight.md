# Mechanism fixes only: execution, risk, volatility, optimizer

Revision after two checks: signal-strengthening changes (full anchor tilt,
faster drift forgetting) did not reproduce on unseen paths, and shrinking
them only shrank the loss. This version removes that whole group and keeps
only structural / accounting corrections, with no new parameters:

- Execution: wider no-trade band with one-step adjustment to target (linear
  costs make frequent small steps pure fee leakage); JITOSOL/SOL shared
  impact as a cross term instead of double-charged diagonal inflation;
  stress decisions need a symmetric minimum interval so one-hour blips
  never trade; held book snapped to the weight grid.
- Risk: stress variance readings combined by geometric mean instead of max
  (no systematic spike uplift); depth stress symmetric (deep pools are a
  calm signal, not just absence of stress); factor penalty scaled with
  stress and charged in variance units.
- Joint book: forward variance mixes over the holding period instead of
  extrapolating the current regime; the 24h volatility profile enters at
  half weight, averaged in log space.
- Volatility: profile reading taken in logs, matching the log-variance
  model, capped symmetrically.
- Challenger: market term demeaned (bs - 1) so the relative beta tilt does
  not reintroduce a common component into the demeaned alpha; stress
  estimate unified with risk.js.
- Optimizer: exact dual QP for the gross cap instead of proportional
  projection (no relative-weight distortion); coordinate descent swept to
  convergence instead of a fixed sweep count.

Public samples (32 paths, in-sample): Sharpe 7.239 vs head 6.700,
delta +0.539, SE 0.133, double-cost delta +0.558, mean gross 0.564,
turnover 0.99x head.
