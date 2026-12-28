# Trust the joint forecast more, cut the gross filler

Second attempt on this branch, replacing the refused anchor-heavy
calibration. This change recalibrates the joint book and its priors:

- Joint-book AVERSION 38 -> 20 and REFERENCE 55 -> 25: the final book
  leans harder on the joint forecast and less on the reference book.
- GROSS_BONUS 4.1e-5 -> 0: no filler trades bought only to raise gross.
- Execution HEAD_ANCHOR 0.2 -> 0: no stale-reference drag on the
  executed book (band unchanged).
- Drift-phase NO_DRIFT share 0.25 -> 0.4, and pair half-life shares
  doubled: priors put more weight on no-drift paths and on the
  JITOSOL/SOL pair reverting.

Local validation on a self-built generator (fresh seeds, 256 paths)
showed Sharpe gains of about +0.10 to +0.15 over head with gross near
the 0.5 floor; public-sample results were weaker. The markets are
simulated; this is a claim about the generator's process, nothing more.
