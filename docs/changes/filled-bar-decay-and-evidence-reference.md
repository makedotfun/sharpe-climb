# Filled-bar decay, evidence-scaled reference, robust pair link

make.fun account: @toananh718

- Filled bars no longer freeze the drift/beta accumulators: on a filled bar the
  numerator and denominator decay by DRIFT_DECAY (anchor, challenger-state,
  drift), so stale evidence ages out instead of staying at full weight.
- The JITO/SOL spread shadow ignores filled pair bars entirely: no spread
  return, no count, no signal, and the spread EMA does not update on them.
- Joint book: the reference weight scales with mean evidence
  (REFERENCE * clamp(1.15 - 5*evidence, 0.75, 1.25)); tiny reallocations
  (< 4x cost) are skipped, small sign flips (< 10x cost) go to zero instead,
  and a target book over gross 1 is not adopted. GROSS_BONUS 4.1e-5 -> 5.1e-5.
- Pair link estimation uses robust weights min(w, w^2) so large joint moves
  cannot dominate the correlation estimate.

Local backtest (32 public paths): Sharpe 7.236 vs head 6.700 (delta +0.536),
mean gross 0.527, invested 0.963, deterministic, floors pass;
double-cost delta +0.673.
