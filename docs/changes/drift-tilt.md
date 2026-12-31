# Drift tilt

## What it does

Two new files tilt whatever book the head answers. They use only the head's answer for the hour and the hour's bars, so
the tilt sits on top of any head. `strategy/index.js` changes in four lines:

- one import;
- one line that creates the tilt;
- the head's returned object is kept as `headStrategy`;
- `onBar` answers `driftTilt(hour, headStrategy.onBar(hour))`, so the tilt is the last step after whatever the head
  does.

The head this sits on (4f3773c) already holds several drift steps. Two read a drift from pool depth and filtered own returns (strategy/flow.js and strategy/tilt.js). One is a Bayes-gated fast own-return drift (strategy/ou-drift.js). The overlay of strategy/overlay.js takes cross-sectional momentum and depth trends. Newest is a last step towards each symbol's own drift, a Kalman filter in strategy/own-drift.js and a lean in strategy/lean.js, called at the end of overlay.js. This tilt comes after all of them through index.js and reads the bars on its own. It adds momentum of each symbol against the group in path volatility, the depth against the group, and the range.

- `strategy/drift-tilt.js`, the forecast. From closed bars only:
  - **The path's own volatility, vs.** The root mean square of the cut hourly log returns since the path's start (r²
    cut at 16 times its 96-hour average), with 24 hours of the symbol's usual volatility mixed in. Moves are measured
    in it: q = r / vs.
  - **The common move and each symbol's own move.** f = the sum of fixed factor weights times q, each q cut at ±3. Each
    symbol's own move is e = q − loading × f, cut at ±0.35.
  - **Three views of each symbol's drift against the group:**
    - momentum m, the average of e (half-life 18 h);
    - depth d, the symbol's log pool depth against the group's, less its own 96-hour average;
    - range v, the log of the hour's log range (at least 0.0005) against the group's, its 5-hour average less its
      168-hour one.

    a = (0.95 m + s × (0.31 d − 0.085 v)) × √(vs × usual vol), with s = √(1 − loading²) / 0.606: the depth and range
    views count more for a symbol whose risk is more its own.
  - **The covariance** has a common part and an own part:
    - the common part: loading × vs × √(0.85 × the 24-hour average of f², cut at 9, + 0.15 × the 240-hour average of f²);
    - the own part: 0.85 × the 5-hour average plus 0.15 × the 240-hour average of each symbol's squared residual, cut
      at 36 times its 96-hour average.
- `strategy/drift-solver.js`, the book. It maximises:
  - the expected gain a·(x − h), where h is the head's book;
  - less 40 × (S h)·(x − h), the risk shared with the head;
  - less ½ × 100 × (x − h)·S(x − h), the tilt's own risk;
  - less a price for each unit moved from the head's book;
  - less the cost of trading from our own last book: spread over 7 hours when the trade leads away from the head's
    weight, and over 14 hours when it leads back toward it.

  No weight differs from the head's by more than 0.20. The gross is held within 1 by a price found by bisection. It is
  solved weight by weight, in closed form along each weight.
- **The price of the move is steered every hour.** It is 5.2 bps × exp((what this path has moved so far − 0.09 ×
  hours counted) / (0.09 × 168)). A path that runs ahead of 0.09 an hour pays more for moving, and one that lags pays
  less. Hours count once the head holds a book.
- **The start.** Until 168 bars are closed it gives back the head's answer unchanged. Its own last book and the counters
  of its pace stay at zero, so the scoring starts with the book the tilt believes it holds. The signals are fed from
  the first bar.
- **When it answers the head's book.** On any missing or non-finite value.

## Why it should help

In these markets each symbol's return against the group drifts for a day or two. Momentum, the relative depth of the
pools, and the relative range are three nearly independent views of that drift: a deep pool, and a calm one, go with a
rising relative price.

- **Path volatility.** Measuring moves in the path's own volatility keeps one wild hour from swamping a quiet symbol.
  The cuts keep single shocks out of the momentum.
- **Covariance.** It follows the recent common and own risk, so the tilt shrinks when the market is rough.
- **Trading cost.** Pricing trades back toward the head more cheaply lets the tilt unwind quickly and enter slowly.
- **The move price.** Steering it every hour holds each path's move near its pace, without a hard switch.

## Figures against this head (tools/backtest.mjs --head, the 32 public samples, in-sample)

- Head 10.67, candidate 12.57.
- Δ̂ 1.905, SE 0.236, move 0.088, Δ̂ at 2× costs 1.499, turnover 1.10× the head's, mean gross 0.882, ic_hour
  0.027.
- **Choosing the move price.** Four prices were measured against this head: 4.2 bps: move 0.098, Δ̂ 1.97; 4.6 bps: move 0.093, Δ̂ 1.95; 5.0 bps: move 0.090, Δ̂ 1.94; 5.2 bps: move 0.088, Δ̂ 1.91; 5.5 bps: move 0.085, Δ̂ 1.85; 6.0 bps: move 0.081, Δ̂ 1.79; 6.6 bps: move 0.077, Δ̂ 1.69; 7.2 bps: move 0.074, Δ̂ 1.61. The one chosen brings the
  move between 0.086 and 0.0905.
- **On the earlier head (18510e7), at the same rule and 6.6 bps:** Δ̂ 2.43, SE 0.29, move 0.089, 2× costs 2.02,
  turnover 1.10×. On 1beae75 an earlier form of the rule gained 2.22 on average over 40 random halves of the paths
  (tenth percentile 1.91).
- **Where the rule came from.** Its constants came from a separate study of the same samples. Only the move price was
  set here.
- **Added time.** About 0.06 to 0.15 ms an hour.

## The shared code made faster, with the same answers

A check refuses a change whose run over its paths takes too long, and each credit adds time. So this change also makes
two files of the shared code cheaper. It changes no constant, rule or order of decisions.

- **`strategy/tilt.js`.**
  - A candidate trade is priced from the book's sums without copying the book, and only the chosen book is built.
  - The parts of a move that do not depend on the market term are computed once per round for the 16 moves.
  - The rebalancing step's choices are laid out once. After the first pass, only the one or two traded symbols are
    refilled.
  - All books share one shape.
- **`strategy/trend-level.js`.**
  - The chance of a turn is a table for the few block lengths.
  - Blocks live in reused typed arrays instead of new objects and copies in every fit.
  - Of the two exponentials per block and middle, the one of zero is taken as one.
  - Each middle's share is computed once.
- **`strategy/drift-tilt.js` and `strategy/drift-solver.js`.**
  - The covariance, the solver's kinks and the hour's head and cost arrays are made once and refilled.
  - The final sweep after the bisection is not repeated: the sweep already made at that price is kept.

Every sum keeps its order, so the results are the same to the last bit; taking an exponential of zero as one is exact.
On this head the answers of every hour of all 32 samples, rounded to one millionth as the engine does, were compared
with those of the same tilt hooked in without these speed steps: all 32 are identical.

CPU time of one sample path in a fresh process, mean over samples 00, 05, 11, 17, 23 and 29 (all taking turns, on a
loaded shared machine): head 4f3773c 0.715 s, this change 0.681 s, 0.95 of the head. The same tilt without the speed
steps took 0.769 s, 1.08 of the head.
