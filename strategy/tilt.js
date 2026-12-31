import { createProjection } from './projection.js';
// Moves a finished book a small, bounded step towards what the currents of flow.js pay for. The step is found greedily: one
// small trade, or a pair of them, at a time, whichever gains most after its cost and its risk, until nothing gains.
import { createFlow } from './flow.js';
import { FEE_BPS, REFERENCE_TRADE_USDC, SLIPPAGE_BPS, SYMBOLS } from './universe.js';

const { abs, log, trunc } = Math;
const M = SYMBOLS.length;
const REACH = 0.09; // most the book may move: sum of |weight - weight before|
const STEP = 0.01; // of one trade
const TRADES = 60; // at most in one hour
const AVERSION = 27; // per unit of hourly variance
const OWN_TAIL = 1.2; // variance to come per unit of the measured one
const MARKET_TAIL = 1.1;
const HOLD = 10; // hours over which a trade has to earn its cost; short, so that only lasting differences are traded
const LEAST = 1e-9;
const GRID = 1000000;
const MOVES = SYMBOLS.flatMap((_, i) => [[i, -STEP], [i, STEP]]);

const costOf = (symbol, bar) => (FEE_BPS[symbol] + SLIPPAGE_BPS) / 10000 + bar.c_depth.reduce((sum, d) => sum + REFERENCE_TRADE_USDC / d, 0);

/** `step` takes a closed hour and the answer to it, and returns the answer moved. */
export function createTilt() {
  const flow = createFlow(), held = new Float64Array(M), tilt = new Float64Array(M);
  const project = createProjection(flow);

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
      const bars = SYMBOLS.map((s) => hour.bars[s]), base = SYMBOLS.map((s) => answer[s] || 0), out = {};
      flow.observe(bars.map((b) => log(b.c)), bars.map((b) => log(b.o_depth[0])), bars.map((b) => log(b.c_depth[0])));
      const w = settle(base, SYMBOLS.map((s, i) => costOf(s, bars[i]) / HOLD));
      for (let i = 0; i < M; i++) {
        const q = trunc(w[i] * GRID);
        tilt[i] = w[i] - base[i];
        held[i] = q / GRID;
        if (q !== 0) out[SYMBOLS[i]] = q / GRID;
      }
      return project(out, SYMBOLS.map((s, i) => costOf(s, bars[i])));
    },
  };
}
