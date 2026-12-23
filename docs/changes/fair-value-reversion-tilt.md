# Fair-Value Reversion Tilt

## Finding

The final layer misprices the strength of the patterns it is fed, in three
places that are one pricing error: a pattern that is present is left
unmodelled, a pattern that is modelled four times over is counted at full
strength each time, and marginal changes to the target are traded on as if
they were worth more than they are.

1. **Fair-value reversion over days is unmodelled.** The design names three
   learnable patterns. Drifts are modelled by many sleeves and the
   JITOSOL-SOL pair by several layers (the pair model itself, a drift tilt,
   a challenger sleeve, an execution tilt), but nothing in the final book
   prices a symbol that has moved far from its own slow fair value coming
   partway back over the following days. The seed's reversal sleeve lost,
   but it fought the drifts ungated and paid full daily trading costs;
   that is evidence about gating and cost, not evidence that the pattern
   is absent. This change adds the pattern in the cheapest, most gated
   form available to the final layer: a slow deviation, demeaned across
   symbols, capped, scaled down in stress, and admitted only while a
   shadow book holding exactly that tilt is earning.
2. **The pair move is overweighted.** Because the pair already enters
   through several layers, averaging its expected move over
   `AHEAD = 100` hours counts it too strongly in this layer. Lengthening
   the averaging window dilutes this layer's copy without touching the
   others.
3. **Marginal target changes are over-traded.** A trade must earn its cost
   over `HOLD = 67` hours, so the no-trade band around the target is
   narrower than the persistence of the marginal changes it trades on.
   Widening the band by pricing trades over a shorter hold keeps the
   changes that persist and drops the ones that would have been traded
   back.

Two measured results point the same way as parts 2 and 3, and are
disclosed here rather than discovered after the fact. A prior candidate
that strengthened the forecast's influence in this layer (lower aversion,
a weaker reference) scored about -0.037 Sharpe against the head
(standard error about 0.025). A later bundle that strengthened the pair
move (`AHEAD = 60`), forced stress de-risking to be traded to, and cut
the gross bonus scored about -0.127 (standard error about 0.051). Those
bundles do not identify their components separately, but the sum of
"trade more, count the pair harder, cut filler" was measured negative
twice, so this change goes the other way on the two components it can
reverse cheaply, and leaves stress pricing and the gross bonus exactly
as they are.

## Change

Three files. `strategy/joint-book.js` gains the fair-value state and two
constant changes; `strategy/pair.js` changes one constant; this note.
`REFERENCE = 55`, `STRESS_HOLD = 0.28`, `STRESS_AVERSION = 1.3`,
`GROSS_BONUS = 4.1e-5` and `EVERY = 12` are unchanged, as is every other
line of both files apart from the comments adjacent to the changes. No
new imports: the pair indices the fair-value code needs are already
imported. No randomness, no clock; the state is a deterministic function
of the closed hours seen so far.

| Constant | Before | After |
| --- | ---: | ---: |
| `AVERSION` (joint-book) | 38 | 34 |
| `HOLD` (joint-book) | 67 | 44 |
| `AHEAD` (pair) | 100 | 180 |

New constants in `strategy/joint-book.js`: `REV_HL = 72` (half-life in
hours of the fair-value average of log prices), `REV_SCALE = 1/288`
(expected hourly log return per unit of log deviation, before the gate),
`REV_CAP = 0.06` (deviation clip), `REV_SHADOW_DECAY = 0.994`,
`REV_STRESS = 0.2`, `REV_MIN_HOURS = 96`.

The fair-value state is updated in `observe`, on every closed hour
including the warm-up, in this order:

1. The shadow book earns first: the gross-one tilt formed at the previous
   close is scored against this hour's returns, and the decayed sums of
   its hourly earnings and their squares are updated
   (`shadowPnl` and `shadowVar`, both decayed by 0.994 per hour, a
   half-life of about 115 hours).
2. The deviation is read off this close against the fair-value average
   through the previous close, for the six symbols other than JITOSOL
   and SOL, and demeaned over those six, so a market-wide move against
   the average is not read as six mispricings. The pair legs are
   excluded because their way back to each other is already priced.
3. The next shadow tilt is formed against that demeaned deviation,
   normalised to gross one (all zero if every deviation is zero).
4. The fair-value average moves toward this close with weight
   `1 - 2^(-1/72)`, about 0.0096.

The average is initialised to the first observed log close, so the first
deviation and tilt are zero. Every step uses only hours that have
closed: the tilt that earns an hour's returns was formed before that
hour, and the deviation that enters a decision is from the latest closed
hour. Decisions still happen only every 12 hours and on stress switches,
so the tilt enters the book at that cadence, not hourly.

In `target`, the opinion enters as an addition to the forecast:
`revMu[i] = gate * clip(-dev[i], -0.06, 0.06) / 288`, multiplied by 0.2
in stress, where `dev` is the stored demeaned deviation (zero for
JITOSOL and SOL). The gate is the shadow book's decayed t-statistic,
`shadowPnl / sqrt(shadowVar + 1e-12)`: shut while fewer than 96 shadow
hours have been scored, shut below a t-statistic of 0.75, fully open at
2.25, linear between.

## Arithmetic

- **Calm scale.** Total aversion in calm hours is
  `AVERSION + REFERENCE`: 38 + 55 = **93 -> 34 + 55 = 89**. The numerator
  (forecast plus 55 times the reference book's implied returns, now plus
  the gated fair-value term) is otherwise unchanged in composition, so
  the smooth part of the calm book scales by 93/89, about **1.045x**,
  and the forecast coefficient rises by the same 4.5% rather than the
  much larger rises in the measured-losing candidates. This is gross
  compensation, bought deliberately (see below), not a claim that the
  forecast deserves more weight.
- **Stress scale.** The stress total is
  `AVERSION * STRESS_AVERSION + REFERENCE`:
  38 * 1.3 + 55 = **104.4 -> 34 * 1.3 + 55 = 99.2**, so the smooth part
  of the stress target is also about 5.2% larger. That is a side effect
  of lowering `AVERSION` with `STRESS_AVERSION` held, stated plainly:
  this change does not de-risk stress further, and the fair-value term
  itself is cut to a fifth in stress. The measured bundle that forced
  stress de-risking lost, and a stress-only difference also pays a much
  larger standard error, so stress pricing is left alone.
- **No-trade band.** The band per leg is proportional to `k/v`, with the
  trade charge `k` inversely proportional to the hold and the curvature
  `v` proportional to total aversion. `HOLD` 67 -> 44 raises `k` by
  67/44, about 1.52x; the calm total falling 93 -> 89 widens the band
  further, by (67/44) * (93/89), about **1.59x** in calm hours. The same
  hold change widens the stress band by the same 1.52x before the
  aversion term. Trades that only just cleared the old band no longer
  happen.
- **Pair dilution.** The pair's expected hourly move is its deviation
  times `(1 - exp(-speed * AHEAD)) / AHEAD`. Lengthening `AHEAD` from
  100 to 180 multiplies that move by about 0.56x at 8- and 16-hour
  reversion half-lives, 0.62x at 32 hours, 0.72x at 64 hours and 0.83x
  at 128 hours: the fast reversions that carry most of the prior are
  diluted most, the slow ones least. The posterior gating of the pair
  is untouched, so paths where JITOSOL does not follow SOL are
  unaffected.
- **Fair-value size.** At a demeaned deviation of 0.04 in log terms and
  a fully open gate, `revMu` is 0.04/288, about 1.39e-4 per hour. Against
  a calm curvature of total aversion 89 times a typical own variance of
  about 5e-5, that is a weight of roughly 0.03 on that leg before the
  deadzone, the gross cap and the hedge; across six legs the tilt's
  gross is of order 0.08-0.12 when the gate is open and deviations are
  typical. The cap bounds `revMu` at 0.06/288, about 2.08e-4 per hour,
  however far a symbol has run. Because the deviation is demeaned and
  the expected return is against it, the tilt is roughly market-neutral
  by construction and mostly rearranges gross between legs rather than
  adding market exposure.

## Expected exposure and turnover

These are analytic estimates anchored on the two measured gross figures
available: an earlier candidate with a weaker reference share measured
mean gross 0.4971 and was refused at the 0.5 floor, and the horizon
bundle's first version measured 0.4873 and was likewise refused. Both
say the head's mean gross is only modestly above the floor, of order
0.50-0.54, so a change that reduces gross is floor-risky and this one is
built to add gross instead.

- **Mean gross about 0.54-0.58.** The 1.045x calm scale adds roughly
  0.02 on a head gross near 0.515; the fair-value tilt, when its gate is
  open, adds of order 0.02-0.05 of net gross after partly offsetting
  existing legs (and nothing when the gate is shut); pair dilution
  removes roughly 0.005 and the wider band's slower entry roughly 0.01.
  The central estimate sits about 0.04-0.08 above the floor, and the
  estimate stays above it even if the head's gross is at the low end of
  its range, because the compensation is a uniform scale rather than a
  hope about the new term. Attenuation through the gross cap at 1 and
  the wider deadzone will eat some of the naive scale-up, as it did in
  the refused candidates; the margin is sized with that in mind, not
  instead of it. Invested share was about 99.7% in the measured bundle
  and is not the binding constraint.
- **Turnover down about 10-25%.** The 1.59x wider calm band dominates:
  marginal rebalances that used to trade no longer do. The fair-value
  tilt moves at the speed of a 72-hour-half-life average and is only
  re-decided every 12 hours, so its own turnover is small; the pair leg
  it partly replaces shrinks. Nothing here approaches a turnover
  increase, let alone a large multiple of the head's.
- **Costs.** The turnover saving is worth more at higher costs, and the
  fair-value term's expected return does not scale with the cost level,
  while the trades it induces are already filtered by the wider band.
  The change should therefore look better, not worse, at twice the
  costs; the part most exposed to costs is the tilt itself on paths
  where the gate opens but the pattern is weak.

## Uncertainty

The size of the gain is genuinely uncertain, and it could be small or
negative:

- **The fair-value pattern may simply be absent on the scored paths.**
  The design is explicit that pattern strengths vary by path and are
  often zero. On a path where deviations from a 72-hour average are
  trend rather than mispricing, the tilt fights the drifts, which is how
  the seed's reversal lost. The gate is the protection: the opinion
  enters only after 96 scored shadow hours and only while the shadow
  book's decayed t-statistic is above 0.75, so on zero-strength paths it
  should mostly stay shut and cost roughly nothing beyond the other two
  components. But a shadow book can earn for a while by luck or by
  riding a drift-dominated stretch, open the gate, and then give it
  back; the decay half-life of about 115 hours means the gate also
  closes slowly. The cap, the demeaning, the exclusion of the pair legs
  and the stress cut to a fifth bound the damage; they do not remove it.
- **The two reversals are sign-supported, not sized.** The measured
  bundles bundle several components, so neither the pair dilution nor
  the wider band has its own measurement. Reversing a measured-negative
  bundle is bounded: if the head was already near optimal in those
  directions, the reversal gains little, and the quadratic logic that
  bounds a whole-bundle reversal well below the required improvement
  applies to these components too. They are included because the sign
  evidence points their way and they save costs, not because either is
  claimed to carry the change alone.
- **The calm scale-up leans, slightly, in a measured-losing direction.**
  Lowering `AVERSION` raises the forecast coefficient by 4.5% and the
  stress target by about 5.2%. That is far smaller than the forecast
  strengthening that measured -0.037, and it is there to keep mean gross
  above a floor that two candidates have already failed, but if
  forecast weight in this layer is harmful at any size, this pays a
  small amount of that harm to buy gross safety.
- **Three components are bundled**, so a paired check cannot attribute
  the result between the new pattern and the two reversals, and the
  bundle sits further from the head than any one component would. The
  mitigations are that each component is small, the new one is gated to
  near-zero when it is not earning, and the difference is spread over
  all hours rather than concentrated in stress episodes, where measured
  standard errors have roughly doubled.

In short: the final layer leaves a named pattern unmodelled while
counting the pair at full strength in its fourth layer and trading
marginal target changes too eagerly. This change prices the missing
pattern in gated, capped, demeaned form, dilutes this layer's copy of
the pair, widens the no-trade band by about 1.59x, and pays for the
gross floor with a uniform 1.045x calm scale rather than with filler.
