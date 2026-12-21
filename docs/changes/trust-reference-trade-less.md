# Trust the reference book a little more, and trade a little less

The head's final book weighs its whole-prefix forecast against the reference book of the other sleeves. This change
leans that balance toward the reference and toward the sleeves themselves, and makes every layer trade less often:

- `joint-book.js`: the reference book's weight rises (REFERENCE 55 to 62) while risk aversion falls (38 to 30), so
  the lean toward the reference is not paid for with a smaller book (attempt 2, below).
- `index.js`: the baseline head book carries more of the reference blend (OUTER_HEAD_W 0.3 to 0.4) and the anchor
  sleeve more of the baseline (ANCHOR_W 0.35 to 0.45).
- `execution.js`: the no-trade band doubles (BAND 1.4 to 2.8, in units of the trade's cost), and a trade that does
  happen goes the whole way (STEP_DAY 0.88 to 1.0) instead of leaving a remainder to trade again tomorrow.
- `challenger.js`: the challenger's adaptive band doubles (BAND_BASE 0.024 to 0.048).
- `drift-phases.js`: the drift posterior is more sceptical — the share of paths with no drift rises (NO_DRIFT 0.25
  to 0.45) and old hours fade twice as fast (FADING 0.0005 to 0.001 per hour).

The idea is one change, not nine: the forecast read off the whole prefix is the noisiest opinion in the book, and
the layers below it churn against each other. Leaning on the slower sleeves, shrinking the drift posterior toward
"no drift", and refusing small trades should keep most of the signal while paying less of the cost of changing
one's mind.

Evidence, all of it weaker than the check's own paths. On the 32 public samples the candidate's Sharpe ratio is
6.86 against the head's 6.70 (Δ̂ +0.161, SE 0.072, ρ 0.997), at 0.93x the turnover and 0.92x the cost, mean gross
0.512; at double costs Δ̂ is +0.198. The same samples mirrored give Δ̂ +0.165, and started 48 hours later (both
ways) +0.033. On 128 fresh paths from a generator of our own, fitted roughly to the samples' volatilities,
correlations and depths and built to DESIGN.md's process (regimes, GARCH, jumps, fair-value reversion, slow
drifts, the JITOSOL/SOL spread), the gain is about zero (−0.003 and −0.035 on two sets of 64, Δ̂ at double costs
+0.056 and +0.001). So the samples say the head over-trades its forecast; our generator, whose drifts are exactly
what the drift posterior assumes, cannot see it. The change is a bet that the house's process is closer to the
samples than to our generator, sized so that being wrong costs little: turnover and costs fall either way.

Attempt 2. The first attempt (REFERENCE 60, AVERSION 40) was refused on the gross floor: mean gross 0.4752 on the
check's paths against the 0.5 floor, though the public samples showed 0.512. Raising both constants had grown the
joint book's denominator from 93 to 100 and shrunk every position by about 7%. This attempt keeps the lean toward
the reference (REFERENCE 62) and instead lowers risk aversion to 30, for a denominator of 92 — a slightly larger
book than the head's, not a smaller one. On the public samples: Sharpe 6.85 against the head's 6.70 (Δ̂ +0.152,
SE 0.076, ρ 0.997), mean gross 0.551, invested 99.4%, turnover 0.99x the head's, Δ̂ at double costs +0.218. If the
check's paths again run about 0.037 below the samples on gross, the scored gross lands near 0.51, above the floor;
that gap is one observation, not a law, and the margin is still thin.
