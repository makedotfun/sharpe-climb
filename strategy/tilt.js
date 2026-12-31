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

// Allocate a second step relative to the published answer. Start at
// that answer on every bar, but charge turnover against our actual
// output. A separate quadratic tracking penalty spreads the scarce
// deviation budget across symbols when several forecasts agree.
function createRebalance(flow) {
  const last = new Float64Array(M);
  const limit = 0.096;
  const tickets = SYMBOLS.flatMap((_, i) => [[i, -0.012], [i, 0.012]]);
  // The choices of one pass, laid out once and refilled: symbol, size, factor change, gain, gross change, move change.
  // The factor change of a choice never changes (the betas are fixed); the part of its gain before the factor term
  // (kept), its size and its move change only when its own symbol is traded, so only those are refilled.
  const choices = { i: tickets.map(([i]) => i), d: tickets.map(([, d]) => d), f: Float64Array.from(tickets, ([i, d]) => d * flow.beta[i]), gain: new Float64Array(2 * M), size: new Float64Array(2 * M), move: new Float64Array(2 * M), a: -1, b: -1 };
  const kept = new Float64Array(2 * M);

  function refill(c, w, base, fees) {
    const i = choices.i[c], d = choices.d[c];
    const tx = abs(w[i] + d - last[i]) - abs(w[i] - last[i]);
    const edge = flow.drift[i] * d - fees[i] * tx / 8;
    const own = 27 * OWN_TAIL * flow.own[i] * d * (w[i] + d / 2);
    const tracking = 750 * flow.own[i] * d * (w[i] - base[i] + d / 2);
    kept[c] = edge - own - tracking;
    choices.size[c] = abs(w[i] + d) - abs(w[i]);
    choices.move[c] = abs(w[i] + d - base[i]) - abs(w[i] - base[i]);
  }

  function rebalance(base, fees) {
    const w = base.slice();
    const risk = 27 * flow.marketVariance() * MARKET_TAIL;
    let x = -1, y = -1; // the symbols traded in the pass before
    for (let pass = 0; pass < 18; pass++) {
      let gross = 0, used = 0, factor = 0;
      for (let i = 0; i < M; i++) gross = gross + abs(w[i]);
      for (let i = 0; i < M; i++) used = used + abs(w[i] - base[i]);
      for (let i = 0; i < M; i++) factor = factor + w[i] * flow.beta[i];
      for (let c = 0; c < 2 * M; c++) {
        const i = choices.i[c], f = choices.f[c];
        if (pass === 0 || i === x || i === y) refill(c, w, base, fees);
        choices.gain[c] = kept[c] - risk * f * (factor + f / 2);
      }
      if (!chooseStep(choices, 1 - gross, limit - used, risk)) break;
      x = choices.i[choices.a];
      w[x] += choices.d[choices.a];
      y = choices.b >= 0 ? choices.i[choices.b] : -1;
      if (y >= 0) w[y] += choices.d[choices.b];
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
// The best is left in c.a (and c.b for a pair, else -1); false when nothing gains.
function chooseStep(c, room, left, risk) {
  let high = 1e-8;
  const reach = left + LEAST;
  c.a = -1;
  c.b = -1;
  for (let a = 0; a < c.gain.length; a++) {
    const size = c.size[a], move = c.move[a], gain = c.gain[a], f = c.f[a];
    if (size <= room && move <= reach && gain > high) {
      c.a = a;
      c.b = -1;
      high = gain;
    }
    // Choices come in symbol order, two per symbol: those of a lower symbol than a's are the ones before 2 * c.i[a].
    for (let b = 0, end = 2 * c.i[a]; b < end; b++) {
      if (size + c.size[b] > room || move + c.move[b] > reach) continue;
      const score = (gain + c.gain[b] - risk * f * c.f[b]) / 2;
      if (score > high) { c.a = a; c.b = b; high = score; }
    }
  }
  return c.a >= 0;
}

/** `step` takes a closed hour and the answer to it, and returns the answer moved. */
export function createTilt() {
  const flow = createFlow(), held = new Float64Array(M), tilt = new Float64Array(M);

  const rebalance = createRebalance(flow);

  // Every book has the same fields, all of them numbers from the start, so that they all share one shape.
  const bookWith = (base, w, exposure, reach, gross) => ({ base, w, exposure, reach, gross, gain: NaN });

  function bookOf(base, w) {
    let reach = 0, gross = 0, exposure = 0;
    for (let i = 0; i < M; i++) {
      reach += abs(w[i] - base[i]);
      gross += abs(w[i]);
      exposure += flow.beta[i] * w[i];
    }
    return bookWith(base, w, exposure, reach, gross);
  }

  // What one trade of size d in symbol i does to the book's sums and what it gains per hour, written into out. The
  // book's weights are read only at i, so a second trade in another symbol can be priced on the first one's sums.
  function price(out, book, i, d, k, market) {
    const from = book.w[i], to = from + d, exposure = book.exposure + flow.beta[i] * d;
    const risk = OWN_TAIL * flow.own[i] * (to * to - from * from) + MARKET_TAIL * market * (exposure ** 2 - book.exposure ** 2);
    out.exposure = exposure;
    out.reach = book.reach + abs(to - book.base[i]) - abs(from - book.base[i]);
    out.gross = book.gross + abs(to) - abs(from);
    out.gain = flow.drift[i] * d - 0.5 * AVERSION * risk - k[i] * (abs(to - held[i]) - abs(from - held[i]));
    return out;
  }

  const allowed = (book) => book.reach <= REACH + LEAST && book.gross <= 1;
  // What a trade's sums and gain are made of, apart from the market term, for each move from the present book: a second
  // trade in another symbol sees the same weight there, so these hold for it too.
  const part = { own: new Float64Array(MOVES.length), drift: new Float64Array(MOVES.length), cost: new Float64Array(MOVES.length), beta: new Float64Array(MOVES.length), reachTo: new Float64Array(MOVES.length), reachFrom: new Float64Array(MOVES.length), grossTo: new Float64Array(MOVES.length), grossFrom: new Float64Array(MOVES.length) };

  function parts(book, k) {
    for (let a = 0; a < MOVES.length; a++) {
      const i = MOVES[a][0], d = MOVES[a][1], from = book.w[i], to = from + d;
      part.own[a] = OWN_TAIL * flow.own[i] * (to * to - from * from);
      part.drift[a] = flow.drift[i] * d;
      part.cost[a] = k[i] * (abs(to - held[i]) - abs(from - held[i]));
      part.beta[a] = flow.beta[i] * d;
      part.reachTo[a] = abs(to - book.base[i]);
      part.reachFrom[a] = abs(from - book.base[i]);
      part.grossTo[a] = abs(to);
      part.grossFrom[a] = abs(from);
    }
  }

  // The gain of move a on top of sums with the given exposure: the same expression as price(), its parts read off.
  function gainOf(a, exposure, market) {
    const moved = exposure + part.beta[a], risk = part.own[a] + MARKET_TAIL * market * (moved ** 2 - exposure ** 2);
    return part.drift[a] - 0.5 * AVERSION * risk - part.cost[a];
  }

  // The book after the best single trade or pair of trades from here, or null; a pair counts half, since it uses twice
  // the turnover. Only the chosen book is built.
  function bestMove(book, k) {
    const market = flow.marketVariance();
    let most = LEAST, bi = -1, bj = -1;
    parts(book, k);
    for (let a = 0; a < MOVES.length; a++) {
      const first = gainOf(a, book.exposure, market), exposure = book.exposure + part.beta[a];
      const reach = book.reach + part.reachTo[a] - part.reachFrom[a], gross = book.gross + part.grossTo[a] - part.grossFrom[a];
      if (first > most && reach <= REACH + LEAST && gross <= 1) { bi = a; bj = -1; most = first; }
      for (let b = 0; b < MOVES.length; b++) {
        if (b >> 1 === a >> 1) continue; // the same symbol: MOVES holds two moves per symbol, in symbol order
        const gain = 0.5 * (first + gainOf(b, exposure, market));
        if (gain > most && reach + part.reachTo[b] - part.reachFrom[b] <= REACH + LEAST && gross + part.grossTo[b] - part.grossFrom[b] <= 1) {
          bi = a; bj = b; most = gain;
        }
      }
    }
    return bi < 0 ? null : build(book, bi, bj, k, market);
  }

  function build(book, a, b, k, market) {
    const next = price(bookWith(book.base, book.w.slice(), NaN, NaN, NaN), book, MOVES[a][0], MOVES[a][1], k, market);
    next.w[MOVES[a][0]] += MOVES[a][1];
    if (b < 0) return next;
    // next can price its own second trade: price() reads its sums before writing them, and its weight at b's symbol is
    // still the one before.
    price(next, next, MOVES[b][0], MOVES[b][1], k, market);
    next.w[MOVES[b][0]] += MOVES[b][1];
    return next;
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
      const base = [], close = [], opened = [], closed = [], costs = [], k = [];
      for (let i = 0; i < M; i++) {
        const s = SYMBOLS[i], bar = hour.bars[s], cost = costOf(s, bar);
        base.push(answer[s] || 0);
        close.push(log(bar.c));
        opened.push(log(bar.o_depth[0]));
        closed.push(log(bar.c_depth[0]));
        costs.push(cost);
        k.push(cost / HOLD);
      }
      flow.observe(close, opened, closed);
      const w = settle(base, k);
      for (let i = 0; i < M; i++) {
        const q = trunc(w[i] * GRID);
        tilt[i] = w[i] - base[i];
        held[i] = q / GRID;
      }
      return rebalance(held, costs);
    },
  };
}
