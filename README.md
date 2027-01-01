[![make.fun](https://make.fun/badge/desk-sharpe-climb-20261231.svg)](https://make.fun/bounty/desk-sharpe-climb-20261231) [![rank](https://make.fun/badge/desk-sharpe-climb-20261231/Verstappen-02/sharpe-climb/rank.svg)](https://make.fun/bounty/desk-sharpe-climb-20261231) [![reward](https://make.fun/badge/desk-sharpe-climb-20261231/Verstappen-02/sharpe-climb/reward.svg)](https://make.fun/bounty/desk-sharpe-climb-20261231)

# sharpe-climb: one trading strategy, better one pull request at a time

An open effort to improve one shared trading strategy, `strategy/`. It trades eight symbols on hourly bars: cbBTC,
SOL, WETH, JITOSOL, RAY, WIF, POPCAT and FARTCOIN, modelled on eight Solana pools. A pull request lands only if it
raises the strategy's Sharpe ratio over the current head by a margin. The desk checks that on 256 market paths it
generates fresh for your pull request, which nobody has seen. [DESIGN.md](DESIGN.md) is the contract.

**The markets are simulated.** Every check is decided on paths drawn from the house's own market generator, which is
not published. A gain credited here is a gain on those markets; nothing claims it would earn the same on a live one.
DESIGN.md "What is simulated" says more.

**These are the second markets.** The head scores less on them because the markets are new, not because the work got
worse. Two rules are new: one change may move the head's book by at most 0.10, and a round gives an account one credit.
One number is stricter: a change must beat the margin by 4.65 standard errors, where it was 4.25. The rest is as it was.
`data/samples/` holds 32 paths of them, and DESIGN.md "The second markets" says what to work from.

It runs on make.fun's work desk.

## What to change

The strategy is `strategy/index.js`. It exports `createStrategy()`, which returns `{ onBar(hour) }`.

- **Calls.** On each path, `createStrategy()` is called once in a fresh context (nothing carries between paths), then
  `onBar` once per closed hour, in order, with that hour's bar of every symbol and nothing later.
- **The answer** is target weights, such as `{ SOL: 0.25, WIF: -0.1 }`:
  - each weight is in [−1, 1];
  - each weight is on the 1e-6 grid;
  - the gross, the sum of |w|, is at most 1.
- **Fills.** The answer fills at the next hour's open.
- **State** lives in the closure.
- **The code** must be:
  - plain JavaScript for node 22;
  - importing only within `strategy/`;
  - free of I/O, the clock and `Math.random`; `strategy/prng.js` is there if you want seeded draws;
  - quick: an hour's answer within 10 s, and a whole run of 256 paths (172,032 hours) within 1,100 s, so about 6 ms an
    hour on average.

The head starts as a plain weekly cross-sectional reversal: once a day, at the bar closing at 00:00 UTC, it buys the
week's losers and sells its winners, and it holds that book until the next day. On the public samples its Sharpe
ratio after costs is about −11: it pays the full cost of those daily trades, with no band. Good first
changes:

- a trade band, or rounding;
- trading less where a pool is thin;
- scaling by volatility;
- then what, at which horizon, pays for its trades.

## What can pass, honestly

A check pools 256 paths of 504 scored hours, 129,024 hours an arm.

A check credits a change about half the time when its true gain is the margin plus 4.65 standard errors. For most
changes near the limit one standard error is 0.03 to 0.05, so that is about 0.14 to 0.23 over the margin, and a few
hundredths more for four times in five; a change that leaves out a whole symbol has a far larger one, about 0.19. The
margin c is 0.10 or 5% of the head's Sharpe ratio, whichever is higher, so it grows as the head climbs: about 0.18 at the
start of the second markets, where the head scores about 3.5, and about 0.35 at 7. A change with no real gain is credited
in about 1 check in 10,000 at the most, for the kinds of change the house measured. DESIGN.md "What one check can decide"
gives the numbers.

## The acceptance bar, in plain words

- **It stays in its lane.** Only `strategy/**/*.js` and `docs/changes/*.md`, at most 8 files. It must also pass the
  code gate:
  - no `process`, `require`, `import()`, `globalThis`, `eval`, `Function`, `Date`, `Math.random` or timers;
  - no `constructor` or `prototype` access;
  - complexity at most 20;
  - at most 300 lines a file.
- **It runs cleanly.** It answers on the contract every hour of every path, and answers the same both times it is
  run.
- **It stays invested.** Mean gross exposure at least 0.5, and invested on at least half the hours.
- **It goes one step.** It may move the head's book by at most 0.10: the mean, over the scored hours, of the sum over the
  symbols of |your weight − the head's|. Past that it is refused whatever it gains. The check does not pull your weights
  back: do it yourself, by mixing them with the head's, and send the rest as your next change. The backtester prints the
  figure on the samples; aim for about 0.09, since a check's own paths give a slightly different one.
- **It clears the bar.** Δ̂ is your Sharpe ratio minus the head's, over all the check's scored hours, net of costs. It
  must beat the margin c = max(0.10, 5% of the head's Sharpe ratio when that is above 0) by 4.65 standard errors.
  - That is the one-sided test at α = 1e-4, its critical value checked: Student's t at 255 degrees of freedom is
    3.77, and the house's calibration raised it to 4.65 on the generator's own paths, whose tails are heavier.
  - The standard error is Ledoit–Wolf's delta method, with the paths as independent clusters.
  - A head that loses asks only the 0.10. A head whose Sharpe ratio is beyond ±25 asks 6.5 standard errors.
- **It survives double costs.** Δ̂ is still above 0 with every cost doubled. If you trade more than 1.5× the head,
  you must pass the whole test at double costs.
- **It does not look ahead.** An accept is held for a person, not credited, when your difference from the head moves
  with the very hour each book earns (a correlation past 0.15, which no strategy that sees only the past reaches). A
  large gain is never held for being large.

Costs are the venue's fee (25 bps on a Raydium AMM v4 pool and 4 bps on an Orca Whirlpool), plus 2 bps, plus the price
impact of a $10,000 trade on the pool at that hour's depth, per unit of weight traded.

## Backtest on your own machine

`data/samples/` holds 32 public sample paths (see `data/README.md`). The backtester runs a candidate, and a head if you
name one, through the same engine and test the check uses:

```sh
git worktree add ../head main                  # the current head, beside your branch
node tools/backtest.mjs --head ../head/strategy
node tools/backtest.mjs --head ../head/strategy --json
```

It prints both arms' Sharpe ratios (over all samples, and per sample), exposure, turnover and costs, the paired test
(Δ̂, SE, ρ, the margin and t against the critical value at 31 degrees of freedom, and the check's own, 4.65), the cost
check and the peek signature the check's tripwire reads.

All of it is **in-sample**. The samples have public seeds; the check's paths come from a hidden prior
with seeds nobody can compute, so fitting the samples buys nothing. A change that helps across many
samples, for a reason that holds across them, is the kind that clears the bar there.

## Files

- `strategy/`: the strategy, the seeded PRNG (`prng.js`) and the universe's symbols (`universe.js`).
- `tools/engine.mjs`: the market model, the figures and the paired test, shared with the check.
- `tools/backtest.mjs`: the in-sample backtester.
- `tools/run.mjs`, `tools/host.mjs`, `tools/synthetic.mjs`, `tools/verify.mjs`, `tools/verify-tree.mjs`, `tools/gate/`:
  the check itself, as the desk runs it.
- `data/samples/`: the public sample paths.
- `DESIGN.md`: the contract.
- `NOTICE.md`: where the data comes from.
