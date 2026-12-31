# Lean once more towards the own drifts, with more whole-book risk aversion

The last step in `lean.js` still prices distance from the previous answer at `RATE` per unit of mean distance
so far, and the both-drifts step after it was credited on top. The own-drift reading is now used by several
steps, each leaving part of it unused because of that distance price. Lowering `RATE` from 0.00325 to 0.0021
lets the book lean further towards the own drifts, while raising whole-book risk aversion `WHOLE` from 60 to 80
keeps the extra distance in the lowest-risk directions and holds turnover at the head's level.

Measured on the 32 public samples against the current head: Sharpe 14.23 to 14.85, delta +0.62 (SE 0.13),
book move 0.085 of the 0.10 limit, delta at doubled costs +0.37, turnover 1.00x. Neighbouring settings behave
monotonically (RATE 0.0022: +0.56 at move 0.084; RATE 0.0018: +0.76 at move 0.100), so 0.0021 keeps a safety
margin under the move limit on unseen paths. The samples are in-sample and the settings were chosen on them, so
the gain there flatters the change; the reason for it is the same one the credited lean steps used — the drift
estimates justify more distance than the distance price allows.
