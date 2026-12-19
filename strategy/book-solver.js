import { JITOSOL, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';
const { abs, max, min } = Math;
const M = SYMBOLS.length;
const GROSS_BONUS = 4.1e-5;
const PAIR_SWEEPS = 5;

// Best weight of one symbol for 0.5 v x^2 - g x + k |x - held| + price |x|: the better of a long and a short position.
function leg(g, v, k, held, price, bound = Infinity) {
  const side = (h) => held + (h > k ? h - k : h < -k ? h + k : 0) / v;
  const loss = (x) => x * (0.5 * v * x - g) + k * abs(x - held) + price * abs(x);
  const long = min(bound, max(0, side(g - price - v * held))), short = max(-bound, min(0, side(g + price - v * held)));
  return loss(long) <= loss(short) ? long : short;
}

export const exposure = (w, beta) => w.reduce((sum, x, i) => sum + x * beta[i], 0);
const grossOf = (w) => w.reduce((sum, x) => sum + abs(x), 0);

// All legs against one charge per unit of market exposure; the right charge is the exposure's own marginal variance.
// JITOSOL and SOL also carry each other's shared shocks (cross) and are settled against each other.
function bookAt(price, { mu, v, k, held, beta, factor, cross }) {
  const w = new Float64Array(M);
  let low = -2 * factor, high = 2 * factor;
  for (let round = 0; round < 24; round++) {
    const charge = 0.5 * (low + high);
    const settle = (i, shared) => { w[i] = leg(mu[i] - charge * beta[i] - shared, v[i], k[i], held[i], price); };
    for (let i = 0; i < M; i++) settle(i, 0);
    for (let sweep = 0; sweep < PAIR_SWEEPS; sweep++) {
      settle(JITOSOL, cross * w[SOL]);
      settle(SOL, cross * w[JITOSOL]);
    }
    if (factor * exposure(w, beta) > charge) low = charge;
    else high = charge;
  }
  return w;
}

// The book with the gross bonus, or with the lowest price on gross that keeps it within one.
function bestBook(problem) {
  const w = bookAt(-GROSS_BONUS, problem);
  if (grossOf(w) <= 1) return w;
  let low = -GROSS_BONUS, high = 1e-4;
  while (grossOf(bookAt(high, problem)) > 1) { low = high; high *= 2; }
  for (let round = 0; round < 14; round++) {
    const price = 0.5 * (low + high);
    if (grossOf(bookAt(price, problem)) > 1) low = price;
    else high = price;
  }
  return bookAt(high, problem);
}


// Complete objective, including the market factor, pair, inventory and gross reward.
function bookLoss(w, {mu, v, k, held, beta, factor, cross}) {
  let loss = 0.5 * factor * exposure(w, beta) ** 2 + cross * w[JITOSOL] * w[SOL];
  for (let i = 0; i < M; i++) loss += w[i] * (0.5 * v[i] * w[i] - mu[i]) + k[i] * abs(w[i] - held[i]) - GROSS_BONUS * abs(w[i]);
  return loss;
}

// The gross reward can make a dual root discontinuous. Minimise the original
// objective in weight space and compare alternative sign regions explicitly.
function settleBook(start, {mu, v, k, held, beta, factor, cross}) {
  const w = start.slice();
  let market = exposure(w, beta), gross = grossOf(w);
  for (let sweep = 0; sweep < 60; sweep++) {
    let change = 0;
    for (let j = 0; j < M; j++) {
      const i = sweep % 2 ? M - 1 - j : j, before = w[i];
      const shared = i === JITOSOL ? cross * w[SOL] : i === SOL ? cross * w[JITOSOL] : 0;
      const g = mu[i] - factor * beta[i] * (market - beta[i] * before) - shared;
      const bound = max(0, 1 - gross + abs(before));
      const next = leg(g, v[i] + factor * beta[i] ** 2, k[i], held[i], -GROSS_BONUS, bound);
      change += abs(next - before);
      market += beta[i] * (next - before);
      gross += abs(next) - abs(before);
      w[i] = next;
    }
    if (change < 1e-8) break;
  }
  return w;
}

export function refineSigns(problem) {
  const start = bestBook(problem);
  let best = start, loss = bookLoss(start, problem);
  for (let flip = -1; flip <= M; flip++) {
    const seed = start.map((x, i) => flip === M || flip === i ? -x : x);
    const trial = settleBook(seed, problem), value = bookLoss(trial, problem);
    if (Number.isFinite(value) && value < loss && grossOf(trial) <= 1 + 1e-12) { best = trial; loss = value; }
  }
  return best;
}

