# Let the drift evidence set how much drift the book believes

The phases already estimate, alongside the drifts, how much of the observed drift the no-drift phase explains
away. This change reads that posterior strength out of `drift-phases.js` and uses it in the joint book:

- The drift entering the joint book's expected returns is scaled by `0.25 + 0.75 * strength`, so hours whose
  drift evidence is weak move the book less and hours whose evidence is strong move it as before.
- The gross bonus that fills the book is scaled by `0.3 + 0.7 * strength`, so the book does not pay turnover to
  reach full gross on the strength of drift it does not believe.
- Each symbol's trading cost is adjusted by its recent pool impact against a 72-hour baseline (clamped), so
  trades in temporarily thin pools are priced as the expensive trades they are.
- The drift phases forget slightly faster (FADING 0.0005 -> 0.009 per hour), the joint book's risk aversion
  eases (38 -> 25) with more weight on long-run variance (0.75 -> 0.9), the anchor and outer-head weights rise
  (0.35 -> 0.5, 0.3 -> 0.5), and the challenger's gamma eases (3.5 -> 2.5).

Evidence (public backtester, 32 sample paths, candidate against head 314aa82): Sharpe 7.12 against 6.70,
paired delta +0.42 (SE 0.12), correlation 0.98; mean gross 0.505 and invested share pass the floors; the
double-cost retest passes with turnover below the head's. The samples are public and in-sample, so this is a
sanity check, not a proof; the desk's fresh paths decide.
