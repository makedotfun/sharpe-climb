# The width of the bars tells when the market trends, and one joint book that uses it

The head trades the output of its execution layer directly. This change puts one last step behind it. The head's book is
read as an opinion, the expected returns for which it would be the right book, and is weighed against a second opinion read
off the whole prefix. Both go into one mean-variance problem (`joint-book.js`), so trading costs, the gross limit and the
hedge are settled once, on the result. The weight of the head's book is set a little above an even share: that gives up
some of the gain and more of the difference's risk.

The second opinion uses what the paths show about themselves:

- **The trend level (`trend-level.js`).** On the public samples the whole market's volatility sits on two levels outside
  stress, the upper one an estimated 15 to 20% higher, and the slow drifts are stronger on the upper one (with the levels of
  other paths in place of the own ones the fit is worse in 31 of 31 tries). So the width of the bars helps to tell when the
  hidden regime trends. The level goes into the variance of every hour and, as evidence, into the phases below.
- **Phases (`drift-phases.js`).** The eight drifts and the course of the regime are estimated together: the phases weight
  the hours in the posterior of the drifts, the drifts and the bars say how well each stretch of hours fits a weak or a
  strong phase. Strengths are mixed over a short grid that includes no drift at all.
- **The pair (`pair.js`).** The own shocks of JITOSOL and SOL are correlated between 0.0 and 0.8, differently on every path.
  Where their spread reverts, it is JITOSOL that moves; the chance of that starts at 10% and has to be earned on the path.
- **The risk model (`volatility.js`).** GARCH market and own variances, a daily profile and a stress multiple, refitted on
  the whole prefix with the bars' ranges. Trades fill after an hour's first five-minute step, whose noise no other symbol
  can hedge.

Evidence. Eight sets of 160 fresh paths from a generator of our own (six with its volatility fitted to the public samples,
two with older priors) give gains in Sharpe between 0.35 and 0.74 (mean 0.59), at twice the trading costs between 0.27 and
0.68 (mean 0.52), with gross at 0.92x and turnover at 0.97x of the head. On priors without a visible trend level the new
reading costs a little; the samples speak against those. The 32 public samples in their own order show no gain (6.70 against 6.70, standard error 0.16); the same
samples started at ten other hours, as they are and mirrored, show 4.96 against 4.49, with a gain in each of the 20 versions.
