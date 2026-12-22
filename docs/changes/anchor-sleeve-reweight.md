# Minimal mechanism fixes: optimizer exact solve, risk stress mean

Revision after three checks: signal-strengthening changes did not reproduce
on unseen paths, and the broader six-file mechanism version also came in
below head on unseen paths (3.92 vs 4.09). Ablation showed most of that
version's public gain came from exposure-increasing accounting changes.
This version strips everything back to two structural corrections, with no
new parameters and no signal changes; every other strategy file is head
unchanged:

- Optimizer: exact dual QP for the gross cap instead of proportional
  projection (no relative-weight distortion); coordinate descent swept to
  convergence (max |dw| < 1e-10) instead of a fixed sweep count, so solver
  noise no longer rivals the cost band.
- Risk: stress variance readings combined by geometric mean instead of max
  (no systematic spike uplift); depth stress symmetric (deep pools are a
  calm signal, not just absence of stress).

Public samples (32 paths, in-sample): delta +0.269, SE 0.121, rho 0.992,
double-cost delta +0.280, floors pass. Subset deltas all positive
(even +0.129 / odd +0.419 / first half +0.281 / second half +0.266).
