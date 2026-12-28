// The final book out of two opinions about the coming days: the reference book of the other sleeves, read as the expected
// returns for which it would be the right book under this risk model, and the forecast read off the whole prefix (drifts
// with their phases, JITOSOL's way back to SOL). Both go into one mean-variance problem, so costs, the gross limit and the
// hedge are settled once, on the result.
import { createLiquidityAllocation } from './liquidity.js';
import { driftAhead } from './drift-phases.js';
import { JITOSOL, readPair, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';
import { barVariance, createVolatility } from './volatility.js';

const { abs, cbrt, max, min, sqrt } = Math;
const M = SYMBOLS.length;
const WARMUP = 168;
const WINDOW = 504; // scored hours
const EVERY = 12; // hours between two decisions, besides the switches of the stress regime
const AVERSION = 9.8; // risk aversion per unit of hourly variance
const REFERENCE = 55; // the same for the reference book, which keeps the result closer to it than an even share would
const HOLD = 55; // hours over which a trade has to earn its cost, growing with the cube root of the prefix
const WIND_DOWN = 100; // hours before the end from which trades have less and less time to pay
const STRESS_HOLD = 0.28;
const STRESS_AVERSION = 1.3;
const GROSS_BONUS = 7.5e-5; // per hour and unit of gross: fills the book where it adds least risk
const SIGNAL_WEIGHT = 0.35; // shrink directional drift toward the reference portfolio
const LASTING_LIFT = 0.75; // share of the present trend level's excess variance that the coming hours keep on average
// Trades fill at opens, after an hour's first five-minute step. What is random in that step is every symbol's own and
// gone by the close: this share of an hour's variance cannot be hedged with another symbol.
const FILL_NOISE = 11 / 72;
const MARKET_VARIANCE = 1.13 - FILL_NOISE; // with jumps, per unit of the model's market level
const OWN_VARIANCE = 1.38 - FILL_NOISE / 3; // the same for an own level, the scale of a Student shock
const LINKED_VARIANCE = 0.7; // part of the pair's own variance that its shared shocks explain at a correlation of one
const PAIR_SWEEPS = 5;

// Best weight of one symbol for 0.5 v x^2 - g x + k |x - held| + price |x|: the better of a long and a short position.
function leg(g, v, k, held, price) {
  const side = (h) => held + (h > k ? h - k : h < -k ? h + k : 0) / v;
  const loss = (x) => x * (0.5 * v * x - g) + k * abs(x - held) + price * abs(x);
  const long = max(0, side(g - price - v * held)), short = min(0, side(g + price - v * held));
  return loss(long) <= loss(short) ? long : short;
}

const exposure = (w, beta) => w.reduce((sum, x, i) => sum + x * beta[i], 0);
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

// Estimate how quickly deviations from a rolling reference close, using past bars only.
function estimatePullback({ n, beta, r, iv, mv, ok }) {
  // Fit a positive reversion rate to the past only, with broad market shocks projected out.
  const gap = new Float64Array(M), decay = Math.exp(-1 / 72);
  let score = 0, precision = 10000; // prior standard deviation 1% per hour
  for (let t = 0; t < n; t++) {
    const offset = t * M;
    let move = 0, mass = 1 / mv[t], displacement = 0;
    for (let i = 0; i < M; i++) {
      const w = beta[i] / iv[offset + i];
      move += w * r[offset + i];
      mass += w * beta[i];
      displacement += w * gap[i];
    }
    for (let i = 0; i < M; i++) {
      const e = r[offset + i] - beta[i] * move / mass;
      const z = gap[i] - beta[i] * displacement / mass;
      const w = ok[t] ? 9 / (8 * iv[offset + i] + e * e) : 0;
      score -= z * e * w;
      precision += z * z * w;
      gap[i] = decay * gap[i] + r[offset + i];
    }
  }
  // Apply only a quarter of the fitted rate to the common leg to limit turnover.
  return 0.25 * min(0.01, max(0, score / precision)) * gap.reduce((a, b) => a + b, 0) / M;
}

// Expected hourly log drift, with a small common pullback and the relative pair signal.
function forecast(vol) {
  const pair = readPair(vol), drift = driftAhead(vol, pair.link);
  const pullback = estimatePullback(vol);
  for (let i = 0; i < M; i++) drift[i] -= pullback * vol.beta[i];
  drift[JITOSOL] += pair.weight * (drift[SOL] - drift[JITOSOL]) + pair.move;
  return { drift, link: pair.link };
}

// Over a multi-day hold, use regime-adjusted long-run variance. The variance tilt is a portfolio preference.
function outlook(vol, { drift, link }, stressed) {
  const { beta, own } = vol, scale = stressed ? vol.stressed ** 2 : 1 + LASTING_LIFT * (vol.liftNow - 1);
  const level = vol.market * scale, market = MARKET_VARIANCE * level;
  const idio = own.map((x, i) => OWN_VARIANCE * x * scale + FILL_NOISE * beta[i] ** 2 * level);
  const shared = LINKED_VARIANCE * link * sqrt(idio[JITOSOL] * idio[SOL]);
  return { beta, market, idio, shared, mu: drift.map((x, i) => SIGNAL_WEIGHT * x + 0.5 * (idio[i] + beta[i] ** 2 * market)) };
}

// The returns for which `book` would be the best one at no cost, for one unit of risk aversion.
function impliedReturns(book, { beta, market, idio, shared }) {
  const pull = market * exposure(book, beta), mu = idio.map((x, i) => x * book[i] + pull * beta[i]);
  mu[JITOSOL] += shared * book[SOL];
  mu[SOL] += shared * book[JITOSOL];
  return mu;
}

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook() {
  const vol = createVolatility(), variance = new Float64Array(M);
  const allocate = createLiquidityAllocation();
  let orders = null;
  let held = new Float64Array(M), elapsed = -1, stressed = 0;

  function target(costs, reference) {
    vol.fit();
    const view = outlook(vol, forecast(vol), stressed), implied = impliedReturns(reference, view);
    const aversion = AVERSION * (stressed ? STRESS_AVERSION : 1) + REFERENCE;
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
    // In volatile regimes, reduce forecast risk before solving the cost-aware allocation.
    const varianceMean = view.idio.reduce((sum, x) => sum + x, 0) / M;
    const scale = min(1.35, max(0.6, (2.5e-05 / varianceMean) ** 0.15));
    // Give early positions time to amortize their spread, then taper new risk gradually.
    const tilt = scale * (1 + 0.1 * Math.tanh((140 - elapsed) / 72));
    return bestBook({
      mu: view.mu.map((x, i) => tilt * (x + REFERENCE * implied[i])), v: view.idio.map((x) => aversion * x), k: costs.map((c) => c / hold),
      held, beta: view.beta, factor: aversion * view.market, cross: aversion * view.shared,
    });
  }

  return {
    // seen: hour of the day, log returns r, whether the bars are whole, and the common switch of the pools' depth
    observe(hour, logClose, { r, ok, edge, hour: hourOfDay }) {
      for (let i = 0; i < M; i++) {
        const { o, h, l } = hour.bars[SYMBOLS[i]];
        variance[i] = barVariance(Math.log(o), Math.log(h), Math.log(l), logClose[i], logClose[i] - r[i]);
      }
      vol.push(hourOfDay, r, variance, ok, edge);
    },
    decide(hourOfDay, costs, book) {
      if (vol.n < WARMUP - 1) return null;
      const now = vol.stress[vol.n - 1];
      elapsed++;
      if (elapsed === 0 || now !== stressed || hourOfDay % EVERY === 0) {
        stressed = now;
        const next = target(costs, SYMBOLS.map((s) => book[s] || 0));
        if (next.every(Number.isFinite)) {
          held = next;
          orders = allocate(held, vol.beta, costs);
        }
      }
      return orders ?? held;
    },
  };
}
