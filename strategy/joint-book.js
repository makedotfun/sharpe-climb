// The final book out of two opinions about the coming days: the reference book of the other sleeves, read as the expected
// returns for which it would be the right book under this risk model, and the forecast read off the whole prefix (drifts
// with their phases, JITOSOL's way back to SOL). Both go into one mean-variance problem, so costs, the gross limit and the
// hedge are settled once, on the result.
import { driftAhead } from './drift-phases.js';
import { JITOSOL, readPair, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';
import { barVariance, createVolatility } from './volatility.js';

const { abs, cbrt, max, min, sqrt } = Math;
const M = SYMBOLS.length;
const WARMUP = 168;
const WINDOW = 504; // scored hours
const EVERY = 12; // hours between two decisions, besides the switches of the stress regime
const AVERSION = 38; // risk aversion per unit of hourly variance
const REFERENCE = 55; // the same for the reference book, which keeps the result closer to it than an even share would
const HOLD = 67; // hours over which a trade has to earn its cost, growing with the cube root of the prefix
const WIND_DOWN = 100; // hours before the end from which trades have less and less time to pay
const STRESS_HOLD = 0.28;
const STRESS_AVERSION = 1.3;
const GROSS_BONUS = 4.1e-5; // per hour and unit of gross: fills the book where it adds least risk
const LONG_RUN = 0.75; // weight of the long-run variance against the current one in the variance ahead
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

// Expected log returns per hour over the coming days, and how much of their own shocks JITOSOL and SOL share.
function forecast(vol) {
  const pair = readPair(vol), drift = driftAhead(vol, pair.link);
  drift[JITOSOL] += pair.weight * (drift[SOL] - drift[JITOSOL]) + pair.move;
  return { drift, link: pair.link };
}

// Variances of the next scored hours and the expected simple returns, half the variance above the log drift.
function outlook(vol, { drift, link }, stressed) {
  const { beta, own, hi, hm } = vol, scale = stressed ? vol.stressed ** 2 : 1 + LASTING_LIFT * (vol.liftNow - 1);
  const ahead = (now) => scale * (LONG_RUN + (1 - LONG_RUN) * now);
  const level = vol.market * ahead(hm), market = MARKET_VARIANCE * level;
  const idio = own.map((x, i) => OWN_VARIANCE * x * ahead(hi[i]) + FILL_NOISE * beta[i] ** 2 * level);
  const shared = LINKED_VARIANCE * link * sqrt(idio[JITOSOL] * idio[SOL]);
  return { beta, market, idio, shared, mu: drift.map((x, i) => x + 0.5 * (idio[i] + beta[i] ** 2 * market)) };
}

// The returns for which `book` would be the best one at no cost, for one unit of risk aversion.
function impliedReturns(book, { beta, market, idio, shared }) {
  const pull = market * exposure(book, beta), mu = idio.map((x, i) => x * book[i] + pull * beta[i]);
  mu[JITOSOL] += shared * book[SOL];
  mu[SOL] += shared * book[JITOSOL];
  return mu;
}

// Disagreement on an asset can be hidden by the common market bet.
// Compare the residuals after removing the market in the diagonal risk
// metric. Where they differ in sign retain a quarter of the new signal.
function combineViews({ mu, beta, idio }, implied) {
  const weighted = beta.map((b, i) => b / max(1e-12, idio[i]));
  const norm = max(1e-12, exposure(beta, weighted));
  const market = exposure(mu, weighted) / norm;
  const prior = exposure(implied, weighted) / norm;
  return mu.map((value, i) => {
    const signal = value - market * beta[i];
    const anchor = implied[i] - prior * beta[i];
    const discount = signal * anchor < 0 ? 0.75 * signal : 0;
    return value - discount + REFERENCE * implied[i];
  });
}

// A large reference book can amplify its own forecast. Compare gross to a
// volatility-adjusted benchmark, with a smaller vote for the breadth of the
// bets (L1/L2 equals two for four equal legs). Ease the penalty when the
// desired exposure is already held. Bound the effect in both directions.
function riskScale(reference, own, held) {
  const gross = grossOf(reference);
  const rms = sqrt(own.reduce((sum, variance) => sum + variance, 0) / M);
  const benchmark = 0.65 * max(0.001, rms) / 0.005;
  const norm = sqrt(reference.reduce((sum, weight) => sum + weight * weight, 0));
  const breadth = gross / max(0.01, 2 * norm);
  const pressure = 0.75 * gross / benchmark + 0.25 * breadth;
  const inventory = grossOf(held) / 0.6;
  return min(1.6, max(0.6, pressure + 0.25 * (pressure - inventory)));
}

const limit = x => min(1, max(-1, x));

// Establish a risk budget from warm-up market loadings and relative
// variance. Retain it across refits to avoid trading on small model changes.
function initialBudget(w, view, vol, implied, stressed) {
  return w.map((weight, i) => {
    const base = 2.05 - 0.4 * limit(view.beta[i] - 1) - 0.4 * stressed;
    const volRatio = sqrt(view.idio[i] / max(1e-12, vol.own[i]));
    const premium = Math.sign(weight) * implied[i] / 0.000002;
    return base * (1 - 0.25 * limit(volRatio - 0.9)) * (1 - 0.1 * limit(premium));
  });
}

// Keep the existing lots' multipliers through partial exits; blend the
// sizing of additions. Reduce redundant bets on the same forecast.
function scaleLots(w, held, lots, budget, view, own, costs, reference) {
  const distance = Math.hypot(...w.map((x, i) => x - reference[i]));
  const adjustment = 1 + 0.3 * limit(distance / 0.2 - 1);
  const market = exposure(w, view.beta);
  return w.map((x, i) => {
    const prior = x * held[i] <= 0 ? 0 : min(1, held[i] / x);
    const fee = costs[i] / (2 * sqrt(max(1e-12, own[i])));
    const risk = budget[i] * adjustment * (1 + 0.2 * limit(fee - 1));
    const conviction = 1 - 0.25 * Math.sign(view.mu[i] * x);
    const factor = 1 + 0.05 * Math.sign(market * x);
    lots[i] = prior * lots[i] + (1 - prior) * risk * conviction * factor;
    return x * lots[i];
  });
}

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook() {
  const vol = createVolatility(), variance = new Float64Array(M);
  let held = new Float64Array(M), elapsed = -1, stressed = 0;

  // Smooth changes in desired risk inside a stable regime. An abrupt
  // transition should be acted on immediately, without stale history.
  let previousScale = 1;
  let budget = null, output = held;
  const lots = new Float64Array(M);
  function target(costs, reference, recovering, changed) {
    vol.fit();
    const view = outlook(vol, forecast(vol), stressed), implied = impliedReturns(reference, view);
    const base = AVERSION * (stressed ? STRESS_AVERSION : 1) + REFERENCE;
    const currentScale = riskScale(reference, vol.own, held);
    const scale = changed ? currentScale : 0.75 * currentScale + 0.25 * previousScale;
    previousScale = scale;
    const aversion = base * scale;
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
    // Carry the fee over a longer horizon when the trend phase is stronger.
    // The volatility model reports variance, so take its square root.
    const horizon = hold * sqrt(vol.liftNow);
    // On the first decision after a liquidity shock, require a little
    // more edge to cover the risk of re-entering before depth stabilises.
    const hurdle = recovering ? 1.1 : 1;
    const next = bestBook({
      mu: combineViews(view, implied),
      v: view.idio.map((x) => aversion * x), k: costs.map((c) => (c / horizon) * hurdle),
      held, beta: view.beta, factor: aversion * view.market, cross: aversion * view.shared,
    });
    if (next.every(Number.isFinite)) {
      if (!budget) budget = initialBudget(next, view, vol, implied, stressed);
      output = scaleLots(next, held, lots, budget, view, vol.own, costs, reference);
    }
    return next;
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
        const changed = elapsed === 0 || now !== stressed;
        const recovering = stressed && !now;
        stressed = now;
        const next = target(costs, SYMBOLS.map((s) => book[s] || 0), recovering, changed);
        if (next.every(Number.isFinite)) held = next;
      }
      return output;
    },
  };
}
