// Moves a finished book a small, bounded step towards what the currents of flow.js pay for. The step is found greedily: one
// small trade, or a pair of them, at a time, whichever gains most after its cost and its risk, until nothing gains.
import { createFlow } from './flow.js';
import { FEE_BPS, REFERENCE_TRADE_USDC, SLIPPAGE_BPS, SYMBOLS } from './universe.js';

const { abs, log, trunc } = Math;
const M = SYMBOLS.length;
const REACH = 0.09; // most the book may move: sum of |weight - weight before|
const STEP = 0.01; // of one trade
const TRADES = 60; // at most in one hour
const AVERSION = 35; // per unit of hourly variance
const OWN_TAIL = 1.2; // variance to come per unit of the measured one
const MARKET_TAIL = 1.1;
const HOLD = 10; // hours over which a trade has to earn its cost; short, so that only lasting differences are traded
const LEAST = 1e-9;
const GRID = 1000000;
const MOVES = SYMBOLS.flatMap((_, i) => [[i, -STEP], [i, STEP]]);

const costOf = (symbol, bar) => (FEE_BPS[symbol] + SLIPPAGE_BPS) / 10000 + bar.c_depth.reduce((sum, d) => sum + REFERENCE_TRADE_USDC / d, 0);

// Allocate a second step relative to the published answer. Start at
// that answer on every bar, but charge turnover against our actual
// output. A separate quadratic tracking penalty spreads the scarce
// deviation budget across symbols when several forecasts agree.
function createRebalance(flow) {
  const last = new Float64Array(M);
  const limit = 0.096;
  const tickets = SYMBOLS.flatMap((_, i) => [[i, -0.012], [i, 0.012]]);

  function rebalance(base, fees) {
    const w = base.slice();
    const risk = 27 * flow.marketVariance() * MARKET_TAIL;
    for (let pass = 0; pass < 18; pass++) {
      const gross = w.reduce((q, x) => q + abs(x), 0);
      const used = w.reduce((q, x, i) => q + abs(x - base[i]), 0);
      const factor = w.reduce((q, x, i) => q + x * flow.beta[i], 0);
      const choices = tickets.map(([i, d]) => {
        const tx = abs(w[i] + d - last[i]) - abs(w[i] - last[i]);
        const edge = flow.drift[i] * d - fees[i] * tx / 8;
        const own = 27 * OWN_TAIL * flow.own[i] * d * (w[i] + d / 2);
        const tracking = 750 * flow.own[i] * d * (w[i] - base[i] + d / 2);
        const f = d * flow.beta[i];
        const gain = edge - own - tracking - risk * f * (factor + f / 2);
        const size = abs(w[i] + d) - abs(w[i]);
        const move = abs(w[i] + d - base[i]) - abs(w[i] - base[i]);
        return { i, d, f, gain, size, move };
      });
      const trade = chooseStep(choices, 1 - gross, limit - used, risk);
      if (!trade) break;
      for (const { i, d } of trade) w[i] += d;
    }
    const out = {};
    for (let i = 0; i < M; i++) {
      last[i] = trunc(w[i] * GRID) / GRID;
      if (last[i]) out[SYMBOLS[i]] = last[i];
    }
    return out;
  }
  return rebalance;
}

// Simultaneous trades can transfer exposure without exceeding the
// gross cap. Their joint utility includes the market cross term.
function chooseStep(moves, room, left, risk) {
  let best = null, high = 1e-8;
  for (const a of moves) {
    if (a.size <= room && a.move <= left + LEAST && a.gain > high) {
      best = [a];
      high = a.gain;
    }
    for (const b of moves) {
      if (b.i >= a.i || a.size + b.size > room || a.move + b.move > left + LEAST) continue;
      const score = (a.gain + b.gain - risk * a.f * b.f) / 2;
      if (score > high) { best = [a, b]; high = score; }
    }
  }
  return best;
}

/** `step` takes a closed hour and the answer to it, and returns the answer moved. */
export function createTilt() {
  const flow = createFlow(), held = new Float64Array(M), tilt = new Float64Array(M);

  const rebalance = createRebalance(flow);

  function bookOf(base, w) {
    const book = { base, w, reach: 0, gross: 0, exposure: 0 };
    for (let i = 0; i < M; i++) {
      book.reach += abs(w[i] - base[i]);
      book.gross += abs(w[i]);
      book.exposure += flow.beta[i] * w[i];
    }
    return book;
  }

  // The book after one trade of size d in symbol i, and what the trade gains per hour.
  function trade(book, i, d, k) {
    const from = book.w[i], to = from + d, w = book.w.slice(), exposure = book.exposure + flow.beta[i] * d;
    const risk = OWN_TAIL * flow.own[i] * (to * to - from * from) + MARKET_TAIL * flow.marketVariance() * (exposure ** 2 - book.exposure ** 2);
    w[i] = to;
    return {
      base: book.base, w, exposure,
      reach: book.reach + abs(to - book.base[i]) - abs(from - book.base[i]),
      gross: book.gross + abs(to) - abs(from),
      gain: flow.drift[i] * d - 0.5 * AVERSION * risk - k[i] * (abs(to - held[i]) - abs(from - held[i])),
    };
  }

  const allowed = (book) => book.reach <= REACH + LEAST && book.gross <= 1;

  // The best single trade or pair of trades from here; a pair counts half, since it uses twice the turnover.
  function bestMove(book, k) {
    let best = null, most = LEAST;
    for (const [i, d] of MOVES) {
      const one = trade(book, i, d, k);
      if (one.gain > most && allowed(one)) { best = one; most = one.gain; }
      for (const [j, e] of MOVES) {
        if (j === i) continue;
        const two = trade(one, j, e, k), gain = 0.5 * (one.gain + two.gain);
        if (gain > most && allowed(two)) { best = two; most = gain; }
      }
    }
    return best;
  }

  function settle(base, k) {
    let book = bookOf(base, Float64Array.from(base, (x, i) => x + tilt[i]));
    if (!allowed(book)) book = bookOf(base, Float64Array.from(base));
    for (let count = 0; count < TRADES; count++) {
      const next = bestMove(book, k);
      if (!next) break;
      book = next;
    }
    return book.w;
  }

  return {
    step(hour, answer) {
      const bars = SYMBOLS.map((s) => hour.bars[s]), base = SYMBOLS.map((s) => answer[s] || 0);
      flow.observe(bars.map((b) => log(b.c)), bars.map((b) => log(b.o_depth[0])), bars.map((b) => log(b.c_depth[0])));
      const w = settle(base, SYMBOLS.map((s, i) => costOf(s, bars[i]) / HOLD));
      for (let i = 0; i < M; i++) {
        const q = trunc(w[i] * GRID);
        tilt[i] = w[i] - base[i];
        held[i] = q / GRID;
      }
      return rebalance(held, SYMBOLS.map((s, i) => costOf(s, bars[i])));
    },
  };
}
