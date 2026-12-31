# sharpe-climb: the design

One shared trading strategy, `strategy/`, improved one pull request at a time. A pull request lands only if it
raises the strategy's Sharpe ratio over the current head by a margin. That is judged on markets the house generates
fresh for that pull request, which nobody, its author included, could have seen. This file is the contract every
check is held to. `tools/engine.mjs` is the same contract as code: the public backtester and the desk's check both
run it.

## What is simulated

Plainly: **every market a check judges is simulated.** None of it is a recording of a real market.

- The eight symbols, their venues, fees, price scales and pool depths are those of eight real Solana pools (the
  table below).
- The prices, the depths and every hour of every path are drawn by the house's generator. How it draws them is not
  published.
- **These are the second markets** ("The second markets", below).
- There is no order book, no other trader, and no impact beyond the cost model's.
- **A gain credited here is a gain on the generator's process**, in expectation over its hidden prior. Nothing here
  claims it would earn the same on a live market.

## Why generated markets

Every price of the real pools is public ledger state. Any past window can be replayed by anyone, and a few hundred
bytes of hourly signs would memorise it, so a "hidden" past holdout would not be hidden. Waiting for bars recorded
after a pull request (sharpe-climb v1) is honest but slow: one week of hourly bars cannot tell a real gain from noise
unless the change barely moves the head, and v1's calibration credited none of its planted honest edits.

So v2 generates its markets. Each check gets K = 256 paths of its own, each 168 warm-up hours and 504 scored hours
of all eight symbols: 129,024 scored hours per arm, against v1's 168.

- **The paths are fresh for each pull request.** Path p is seeded by HMAC-SHA256 over the house's secret key of the
  version, the digest of the candidate's `strategy/` files, the digest of the head's, and p. The same files always
  get the same paths, so resubmitting cannot re-roll them; any byte changed gets new ones.
- **Each path has its own parameters,** drawn from a hidden prior. A change has to help over the whole prior, learning
  each path as it goes, not decode one fixed world.
- **The noise is unpredictable:** a cryptographic stream (AES-256-CTR), never `Math.random`.
- **The generator, its prior and the key are the house's.** They reach a check as hidden input and are in neither this
  repository nor the image.
- **The samples.** `data/samples/` holds 32 paths drawn by the same generator from a prior of their own with public
  seeds, for backtesting. They share no seed with any check, so memorising them buys nothing.
- **Rotation.** The house may publish a new version every few rounds, or at any sign of the last one being fitted. The
  head is re-run on every check's own paths, so no stored score goes stale.

## The second markets

- **What changed.** The markets a check draws. The eight symbols, their venues, fees and costs, the bars and the length
  of a path are as they were.
- **Earlier descriptions do not hold here.** What earlier versions of this file said of how the markets are made was
  about the first ones. How these are made is not published.
- **What did not.** The margin, the exposure floors, the double-cost check, the gate and the classes are the same to the
  digit. Nothing was loosened.
- **One rule is new: the limit.** One change may move the head's book by at most 0.10 ("The bar"). Without it, one
  large change can raise the margin past what anybody after it can reach. With it the climb goes in steps, and there is
  a next one to take. A round of the campaign's own rules may say, too, that it gives an account one credit.
- **One number was tightened.** The critical value is 4.65, where it was 4.25. The house's calibration asked for it:
  a change with no real gain is credited in about 1 check in 10,000 at the most, for the kinds of change the house
  measured.
- **The head scores less on them, and that is the markets, not the work.** It was built on the first markets, and on
  those it still scores what it did. The margin follows the head's score by the same rule as ever, so it starts lower
  too.
- **What to work from.** `data/samples/` holds 32 new paths (`public-v2`). The old samples are of the old markets: a
  change that helped there may do nothing here.

## The universe (v1)

The eight symbols of sharpe-climb v1, modelled on these Solana pools. A SOL-quoted asset is priced in USDC through
the SOL/USDC pool, so every price is USDC, and its open depth has two hops: its own pool and then the SOL/USDC leg.

| Symbol | Pool | Venue | Quote |
|---|---|---|---|
| CBBTC | `HxA6SKW5qA4o12fjVgTpXdq2YnZ5Zv1s7SB4FFomsyLM` | Orca Whirlpool | USDC |
| FARTCOIN | `Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw` | Raydium AMM v4 | SOL |
| JITOSOL | `Hp53XEtt4S8SvPCXarsLSdGfZBuUr5mMmZmX2DRNXQKp` | Orca Whirlpool | SOL |
| POPCAT | `FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo` | Raydium AMM v4 | SOL |
| RAY | `6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg` | Raydium AMM v4 | USDC |
| SOL | `58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2` | Raydium AMM v4 | USDC |
| WETH | `HktfL7iwGKT5QHjywQkcDnZXScoh811k7akrMZJkCcEF` | Orca Whirlpool | SOL |
| WIF | `EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx` | Raydium AMM v4 | SOL |

## The markets

- **A path** is 672 consecutive hourly bars of all eight symbols: 168 warm-up hours, then 504 scored hours. The
  strategy sees the warm-up too; nothing is scored on it.
- **A bar** covers one UTC hour, and `t` is its close in ms. Synthetic hours start at 2031-01-06T00:00Z.
  - **o** is the price after the hour's first five minutes, **c** its close, **h** and **l** its extremes.
  - **o_depth and c_depth** are the pool's depth at the open and the close, per hop, in whole USDC.
  - **A carried bar.** An hour with no sample repeats the previous close and depth and is marked `filled`, as a real
    recorder's would; the latent price moves on.
- **How the paths are made** is the house's and is not published. The samples are what there is to learn it from.

## The strategy contract

`strategy/index.js` exports `createStrategy()`. It returns `{ onBar(hour) }`.

- **Calls.** On each path, `createStrategy()` is called once, in a fresh context with every module loaded anew, so
  nothing (module state included) carries from one path to the next. Then `onBar(hour)` is called once per closed
  hour, in order: the warm-up's hours first, then the scored ones.
- **The hour.** Each call carries that hour's bars of every symbol and nothing later. `hour` is
  `{ t, bars: { SYMBOL: { t, o, h, l, c, o_depth, c_depth, filled } } }`:
  - prices are USDC per whole unit of the asset;
  - depths are USDC per hop;
  - `filled` is true on a carried hour.
- **The answer** is target weights: a plain object of symbol to number. A missing symbol is 0. The rules:
  - each weight is in [−1, 1], and a negative weight is a short;
  - each weight is on the 1e-6 grid;
  - the gross, the sum of |w|, is at most 1;
  - weights answered after hour k fill at hour k + 1's open.
- **State** lives in the closure.
- **The code** is plain JavaScript for node 22, and the rules on it are:
  - ES modules, importing only within `strategy/`;
  - no I/O, no clock and no randomness: no `Date`, `performance`, timers or `Math.random`;
  - `strategy/prng.js` is a seeded generator, for a strategy that wants random draws;
  - the same bars give the same answers, every run.
- **The budget.** A path's load (its modules and `createStrategy()`) within 10 s; each hour's answer within 10 s (the
  check's `--hour-ms`); one run of all 256 paths (172,032 hours) within 1,100 s (its `--run-ms`), so about 6 ms an
  hour on average, the runner's own time included; the current head's own run has twice that, 2,200 s. A check runs
  the head once and the candidate once, and a second time only when its first run beats the head by more than the
  margin (see "The check").
- **The gate.** The check refuses code that reaches outside:
  - `process`, `require`, `import()`, `globalThis`, `Function`, `eval`, `Reflect`, `Proxy`;
  - `WebAssembly`, `SharedArrayBuffer`, `Atomics`;
  - `constructor`, `__proto__` and `prototype` member access;
  - node modules.
- **Code quality.** It also holds the same limits as the desk's other campaigns:
  - complexity 20 per function;
  - 300 lines per file;
  - no literal over 1 KiB;
  - at most 3% duplicated new lines.
- **The paths.** A pull request may change only `strategy/**/*.js` and `docs/changes/*.md`, at most 8 files. A
  `docs/changes/<name>.md` note saying what the change does is welcome, and nothing scores it.

## The market model

The model is the same for both arms, the head and the candidate, on every path.

- **Fills.** Scored hour j's weights are the answer after hour j − 1; the first scored hour takes the warm-up's last
  answer. They fill at hour j's open. The book is flat before the scored hours.
- **Cost.** Each unit of weight traded at an open costs:

  `κ = (fee + 2 bps) + $10,000 × Σ_hops 1 / o_depth`.

  - The fee is the venue's: 25 bps on a Raydium Standard AMM v4 pool (SOL, RAY, WIF, POPCAT, FARTCOIN), 4 bps on an
    Orca Whirlpool (CBBTC, WETH, JITOSOL).
  - The 2 bps is a modelled slippage.
  - The last term is the constant-product price impact of a fixed $10,000 reference trade on a pool as deep as that
    bar's open depth. A SOL-quoted asset's two hops trade in series, as one pool of depth 1 / (1/D1 + 1/D2).
- **Linear cost.** The cost is linear in the weight traded, so trading half as much costs exactly half. Scaling a
  book down never buys a better Sharpe ratio: every return scales with it.
- **The hour's return** is r_j = Σ_i w_i × (next open / this open − 1) − Σ_i |Δw_i| × κ_i.
  - "Next open" is the next fill's price.
  - The last scored hour runs to its own close.
- **A simplification.** Weights are held for the hour as answered. The drift between two answers is neither traded nor
  charged.

## The figures

All over the 256 × 504 = 129,024 scored hours of a check, the paths' hours one after another:

- **Sharpe ratio:** mean(r) / sd(r) over the hourly net returns, with sd taken over n − 1.
  - It is annualised by √8760, the hours in a year. That is a convention: square-root scaling assumes independent
    hours.
  - A flat book has none.
- **Mean gross exposure:** the mean over the hours of Σ|w|.
- **Invested share:** the share of the hours with a gross above 0.
- **Turnover:** the mean weight traded per hour, each path's entry from flat included.
- **The 2× replay:** the same answers with every cost doubled (fee, slippage and impact).

## The paired test

The test compares the candidate's hourly net returns a with the head's b, on the same paths. It is Ledoit & Wolf's
test of a Sharpe ratio difference ("Robust performance hypothesis testing with the Sharpe ratio", Journal of
Empirical Finance 15, 2008, 850–859), with the paths as clusters.

- **The gain:** Δ̂ = Ŝ_a − Ŝ_b, both annualised, each over all n scored hours.
- **The standard error, SE.**
  - It comes from the delta method on (mean a, mean b, mean a², mean b²) over all n hours.
  - Their long-run covariance is taken by path clusters: each path's sum of the four centred moment series, u_p, and
    Ψ = K/(K − 1) × (1/n) × Σ_p u_p u_p′ (the CR1 estimator).
  - Why clusters: each path has its own parameters, so the difference between the arms has a path-level part that is
    shared by all of a path's hours. A short-lag kernel, as v1 used, cannot see it; independent paths can.
  - SE is annualised like Δ̂.
- **The margin:** c = max(0.10, 0.05 × max(Ŝ_head, 0)).
  - A head that loses asks the floor, 0.10, however much it loses.
- **Accept** when t = (Δ̂ − c) / SE is at least the critical value, 4.65. The one-sided Student-t value at α = 1e-4
  with K − 1 = 255 degrees of freedom is 3.77, and the calibration raised it: on the generator's own paths some families
  of changes have heavier tails than the t. On the first markets 4.25 held every family measured then to 1 in 10,000 at
  its 95% bound. For the second the house planted many more ordinary kinds: a symbol left out or doubled, a book acted on
  days late or redrawn every few days, caps, rounding, a constant moved by a tenth, an older head mixed in. At
  4.65 a change with no real gain is credited in about 1 check in 10,000 at the most, for the kinds of change the house
  measured. A change that truly gains nearly the margin is credited more often than that, and one that copies the head
  almost whole the most often: the margin is taken from the head's score on the check's own paths, and moves with it. (The
  campaign's open unit was posted with the first markets, and its text still names their value, 4.25; a posted unit is
  never rewritten. This file and the check's own constants are what counts.)
- **A far head.** Against a head whose |Ŝ_head| is past 25, the critical value is at least 6.5: far from 0 a Sharpe
  ratio is carried by its standard deviation, which the delta method's standard error understates.
- **No decision:** a standard error of 0, as when the arms earn the same every hour, or an arm with no variance,
  decides nothing and is not accepted.

The paths are new for each distinct change, so the test is not adaptive to them; what counts is how many tests are
run. Of 10,000 checks of changes with no real gain, about one at the most is credited, for the kinds of change the house
measured. That says nothing of a change whose real gain is near the margin (above).

## What one check can decide

SE is set by how your change differs from the head, hour by hour, and not by how much it gains. The smallest true gain a
check credits half the time is about **c + 4.65 × SE**, and 80% of the time c + (4.65 + 0.84) × SE. c is 5% of the head's
Sharpe ratio, so it grows with every credit. On the second markets the first head scores about 3.5 on a check's paths:

| SE on a check | which changes had it in the house's runs, all within the limit | over c: half the time / 80% | at a head of 3.5 (c about 0.18) | at a head of 7 (c about 0.35) |
|---|---|---|---|---|
| 0.02 | a tilt of many small weights | 0.09 / 0.11 | 0.27 / 0.29 | 0.44 / 0.46 |
| 0.03 | most changes near the limit | 0.14 / 0.16 | 0.32 / 0.34 | 0.49 / 0.51 |
| 0.05 | the same, on a head several credits on | 0.23 / 0.27 | 0.41 / 0.45 | 0.58 / 0.62 |
| 0.12 | a few large differences in one or two symbols | 0.56 / 0.66 | 0.73 / 0.83 | 0.91 / 1.01 |
| 0.19 | one symbol left out | 0.88 / 1.04 | 1.06 / 1.22 | 1.23 / 1.39 |

(c is taken from the head's score on each check's own paths, so it moves a little from check to check, and the figures
with it.) tools/backtest.mjs --head prints the SE on the 32 samples; a check pools twelve times their hours, so its SE is
about 0.3 of that one. A change with no real gain is credited in about 1 check in 10,000 at the most, for the kinds of
change the house measured. CALIBRATION.md (the house's) measures what the generator's own paths give.

## The bar

`tools/verify.mjs` decides in the trusted pod, in this order. It never runs the submission. It generates the check's
paths again from the house's hidden input, holds stage one's to them, and recomputes both arms' books with the engine
from the answers the untrusted pod recorded.

1. **Scope.** Every file must be under `strategy/**/*.js` or `docs/changes/*.md`, and the gate must be clean over the
   merged tree. Otherwise the pull request is refused, out of scope or as a policy violation.
2. **The run.** Each arm runs over every path and must answer on the contract, every hour; an arm that runs twice
   must answer the same both times (see "The check" for how many runs each arm gets). A candidate that crashes,
   stalls, answers off shape or answers differently between runs is refused. If the head does, that is the house's
   fault, never the contributor's. Stage one's paths must be the check's own, bar for bar. Nothing is accepted on one
   run of the candidate: an accept needs its two runs, alike.
3. **The floors.** The candidate's mean gross exposure must be at least 0.5, and it must be invested on at least 50%
   of the scored hours. That shuts out the "go to cash" and one-lucky-trade Sharpe ratios.
4. **The limit.** The change may move the head's book by at most 0.10: the mean, over every scored hour of every path, of
   Σ|w_cand − w_head| over the symbols, both books as held after the hour's answer. Past it the pull request is refused
   whatever it gains, and its gain is still reported. The check never scales a book back: what becomes the head is your
   code, so your code must answer within the limit. Mixing does it: weights a share s of the way from the head's to
   yours move the head s times as far as yours do.
5. **The bar.** t must be at least the critical value, with c = max(0.10, 0.05 × max(Ŝ_head, 0)); against a far head
   the critical value is at least 6.5. Otherwise the pull request is refused, below the improvement bar.
6. **Costs.** Δ̂ must still be above 0 with every cost doubled. A candidate trading more than 1.5× the head's
   turnover must pass the whole test again at 2× costs.

Two more rules apply after the bar:

- **The tripwire.** An accept that looks like it read its future is not credited. It is held for a person to look at,
  as a guard against a sandbox escape (the generator and key are in the untrusted pod's hidden input, so an escape
  could reach them). It fires when **the peek signature** is past 0.15. The signature compares the candidate's
  difference from the head, d = w_cand − w_head, with the move each hour's book earns, from its fill open to the next
  open: their correlation over every path's hours and symbols, each path's and symbol's d and move taken about their
  own means. So a constant tilt scores nothing; only when the book moves counts.
  - A causal change cannot see the move its book earns, so its signature is the size of real skill, a few
    hundredths.
  - A book that reads its next hour carries that hour in d. Against the seed head its signature is about 0.26 (past
    0.15 several times over), and the same however small its share of the book.
  - **Δ̂ and the candidate's own Sharpe ratio are never held.** A large gain over a losing head is what the climb is
    for.
  - The check also reports, and never holds on, two more figures: the same correlation over the day after the fill
    (ic_day), and the share of hours the difference earned more than 0. The day-ahead correlation cannot be a bar. On
    the generator's own paths, a book that knows the next day reads about 0.06 to 0.2 there, depending on the head. Honest
    changes read anywhere from −0.11 to 0.09, also depending on the head: a causal tilt beside a head with room reads
    0.09, inside the next-day book's range against that same head. No single threshold holds the one and never the
    other.
- **Credit once.** The same change, meaning the same strategy files with the same contents, is credited once, to the
  first valid receipt.

## Classes

An accepted change's credit class comes from its shrunk gain, Δ_s = Δ̂ × τ² / (τ² + SE²) with τ = 0.25. Shrinking
takes the winner's curse off a gain measured once.

| Δ_s | Class | Weight |
|---|---|---|
| under 0.25 | w1 | 1 |
| from 0.25 | w2 | 2 |
| from 0.5 | w3 | 3 |
| from 1 | w5 | 5 |
| from 2 | w8 | 8 |

## The check

There are two pods. Neither one alone both runs the code and decides.

- **Stage one, untrusted.** It generates the check's 256 paths from the house's hidden input, then runs the head (the
  staged `/base`) and the candidate, each in its own child process under node's permission model, which reads only
  its strategy directory. On each path the strategy is loaded in a fresh context with code generation from strings
  off. Every 32 paths a new process takes over, so what earlier paths left in memory never adds up. If a process dies,
  or misses a time limit while it holds earlier paths, the path it was on runs again alone in a new one, and only a
  failure there counts against the strategy.
  - The runner writes one hour, waits for that hour's answer, then writes the next. So a path's future is never in
    the strategy's memory or readable by it.
  - Only JSON text crosses the boundary.
  - Every run is inside per-load, per-hour and whole-run time budgets (10 s, 10 s and 1,100 s). The
    current head's own run has twice the whole-run time, 2,200 s.
- **The runs.** A check is two runs, three for a candidate worth crediting, one at a time:
  - **The head, once.** Its determinism is proven where it is the tree under check: the whole-tree check runs the
    head twice and holds the two runs equal. The sandbox takes the clock, the randomness and shared memory away, so
    the same files answer the same bars the same way; a second run of the head in every check proved nothing new and
    cost as long as the candidate's run. If the head does not run whole, the candidate does not run at all, and the
    check is the house's fault.
  - **The candidate, once,** after the head's run has ended, in another process.
  - **The screen.** Stage one then computes the paired test on the two arms' books, with the very function stage two
    judges with, under the default constants (the smallest margin the house may set, so its t is at least the t stage
    two computes). Only when t is above 0, Δ̂ past the margin, does the candidate run a second time, and the two runs
    must answer the same. A candidate at or under 0 cannot reach the critical value, 4.65, so it is judged on its one
    run.
  - **No accept on one run.** Stage two accepts a candidate only on two runs that answer the same. A candidate that ran
    once and would be accepted means stage one skipped a run it owed; that is the house's fault, and the check runs
    afresh.
  - None of this changes the test, its constants, the paths or the calibration: only how many times each arm runs.
- **Stage two, trusted.** It regenerates every path, holds each to the digest stage one names, recomputes both books
  with `tools/engine.mjs`, and judges as above.

## The constants

These are house constants, read by the check alone and set by the calibration, which runs the seed head against
planted honest and dishonest changes on the generator's own paths:

- the critical value, 4.65 (Student's t at 1 − 1e-4 with 255 degrees of freedom is 3.77; raised where the measured
  false-accept rate needs it, never lowered);
- the far head's bound and critical value, 25 and 6.5;
- c's two terms, 0.10 and 0.05;
- the exposure floors, 0.5 and 50%;
- the most one change may move the head's book, 0.10;
- τ, 0.25;
- the tripwire on the peek signature, 0.15.

Tightening one needs no notice. Loosening one to pass more changes is never done.

## The seed head

The first head is a plain weekly cross-sectional reversal, rebalanced once a day (`strategy/index.js`,
`strategy/reversal.js`).

- **The signal.** It takes each symbol's return over the last 168 hours (as many as it holds, up to that), less the
  cross-sectional mean. It buys the losers and sells the winners in proportion, dollar-neutral, gross 1.
- **The rebalance.** It takes a new book at the first hour it can and then at each bar closing at 00:00 UTC, and holds
  it between. It trades the whole difference each time, with no band and no regard for a pool's depth.
- **Where it starts.** On the public samples its Sharpe ratio after costs is about −11 (tools/backtest.mjs), at a
  turnover of about 0.02 an hour: most of what it loses is the cost of its daily trades. There is a long way up.
- **The floors.** It is invested every hour from its second, at a gross of 1: clear of both exposure floors.

Trading less, or less where a pool is thin, is the first thing to find; then what, at which horizon, pays for its
trades.
