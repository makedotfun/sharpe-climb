# Fade old evidence, shrink the books

Six constant changes, no structural change:

- `drift-phases.js`: FADING 0.0005 -> 0.0015. Hours from weeks ago say less
  about today's drift, so the posterior follows the current phase sooner.
- `challenger.js`: CM_BASE 0.08 -> 0.18. The challenger book pays a higher
  base cost charge before it trades away from the reference.
- `index.js`: PRIM_GAMMA 11.6 -> 17. The primary sleeve is sized with more
  risk aversion.
- `joint-book.js`: GROSS_BONUS 4.1e-5 -> 5e-5. Slightly stronger pull to
  fill the book where it adds least risk, keeping mean gross up while the
  other changes shrink positions.
- `execution.js`: HEAD_ANCHOR 0.2 -> 0.3 and GAMMA 26.5 -> 45. Execution
  stays closer to the reference book and reprices it with more risk aversion.

Rationale: the previous candidate trusted the reference book and traded
less, which helped on the public samples but did not reproduce on fresh
paths. This change instead discounts stale drift evidence and shrinks every
sleeve's sizing, which was positive on the public samples, on mirrored
samples, and on independently generated synthetic markets across weak,
strong, high-volatility and low-volatility regimes. Public-sample figures
are in-sample and prove nothing on their own.
