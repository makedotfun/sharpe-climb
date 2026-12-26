# Cost-aware turnover suppression in the hourly execution layer

Target file: `strategy/execution.js` (two constants only; see the accompanying
unified diff `strategy/execution.js.patch` in the local proposal bundle — when
this is submitted as a pull request, only the edited `strategy/execution.js`
and this note go in, per the campaign's path rules).

Base head this was written against: `aafda5b4c6c7b2895965ceee9ff869ad481bce4e`
(campaign `sharpe-climb`, per `GET https://make.fun/api/desk/campaigns/sharpe-climb`).

## The finding

The daily reference book and the joint book move on a horizon of days, but the
execution layer reprices every hour and currently closes 88% of the gap to its
hourly target each hour (`STEP_DAY = 0.88`), suppressing only trades smaller
than `1.4 * costs[i]` in weight (`BAND = 1.4`). Much of the hour-to-hour
movement in that target is estimation noise in the posterior (mu, risk,
stress), not new alpha: the underlying signals (slow drifts, fair-value
reversion over days, the JITOSOL/SOL spread) persist far longer than one hour.
Chasing that noise pays the full linear trading cost — venue fee plus 2 bps
slippage plus pool-depth impact — for a benefit that, near the optimum, is
only second-order in the size of the trade (envelope theorem), while the cost
is first-order. That asymmetry is exactly where a no-trade band and partial
adjustment earn their keep.

## The change

Two bounded constant changes in `strategy/execution.js`, nothing else:

- `STEP_DAY`: `0.88` → `0.75`. Partial adjustment toward the hourly target
  (Garleanu–Pedersen style): with multi-day alpha and hourly repricing, the
  extra tracking lag is a fraction of an hour of signal decay, while traded
  volume — and therefore cost drag — falls roughly in proportion to the step
  reduction on the noise-driven part of the target's movement.
- `BAND`: `1.4` → `2.5`. Widen the cost-scaled deadband so micro-trades whose
  expected gain cannot cover their own cost are skipped outright. The band
  stays proportional to each symbol's current cost estimate, so thin,
  expensive pools get a wider band automatically.

Unchanged on purpose: the initial entry step (`STEP_INIT`), the full step on
stress-edge entries (`isEdgeEntry` still trades at step 1.0), all alphas,
covariances, gammas, the gross limit, and every interface. No new imports, no
new state, no banned constructs; file length and complexity are untouched.

## Why this should raise Sharpe, in principle

- Cost drag is a certain, linear subtraction from hourly returns; the alpha
  given up by slower tracking of a days-horizon signal is small and
  second-order near the optimum. Cutting noise-driven turnover therefore
  raises mean net return at essentially unchanged variance.
- The book tracks the head very closely (same signals, same targets, slightly
  smoother path to them), so the paired test's standard error stays small —
  this is the class of change the campaign design says needs only a few
  tenths of true Sharpe gain to be credited.
- Trading less also helps the double-cost replay: the candidate's advantage
  grows, rather than shrinks, when every cost is doubled, and turnover stays
  well under the 1.5× head threshold.
- Mean gross exposure is unaffected in steady state (the same targets are
  reached, just a few hours later), so the exposure floors are not put at
  risk by this change.

## Risks and honest caveats

- **Not backtested.** This proposal was prepared under a local safety
  restriction that forbade executing the strategy repository's code, so no
  local backtest was run and no Sharpe gain is claimed as measured. The
  argument above is theoretical; the numbers must come from the desk check
  (256 fresh hidden synthetic paths) or from a backtest in a trusted
  environment before submission.
- If the hourly target's movement is mostly real, fast-decaying alpha rather
  than noise, slower adjustment gives back more alpha than it saves in costs
  and the change will (correctly) fail the margin. The parameter moves are
  deliberately modest (0.88→0.75, 1.4→2.5) to bound that downside and keep
  the change easily reversible.
- In a fast regime break, the wider band could delay a needed reduction by
  an hour or two on small legs; the stress-edge full step and the daily
  joint-book redecision (which also fires on stress switches) remain as the
  fast paths.
- The true gain may simply be smaller than the 0.10 margin plus 4.25
  standard errors, in which case the check refuses it and nothing is lost
  beyond the attempt.

## Submission note

Prepared locally only. It still needs the account owner's confirmation, then
submission as a pull request against the shared strategy repository (or via
the desk API) so the official check can judge it. Do not submit without that
confirmation.
