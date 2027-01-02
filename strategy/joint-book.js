// The final book out of two opinions about the coming days: the reference book of the other sleeves, read as the expected
// returns for which it would be the right book under this risk model, and the forecast read off the whole prefix (drifts
// with their phases, JITOSOL's way back to SOL). Both go into one mean-variance problem, so costs, the gross limit and the
// hedge are settled once, on the result.
import { driftAhead } from './drift-phases.js';
import { ouDriftAhead } from './ou-drift.js';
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
const HOLD = 80; // hours over which a trade has to earn its cost, growing with the cube root of the prefix
const WIND_DOWN = 100; // hours before the end from which trades have less and less time to pay
const STRESS_HOLD = 0.28;
const STRESS_AVERSION = 1.3;
const GROSS_BONUS = 7.5e-5; // per hour and unit of gross: fills the book where it adds least risk
const LONG_RUN = 0.75; // weight of the long-run variance against the current one in the variance ahead
const LASTING_LIFT = 0.75; // share of the present trend level's excess variance that the coming hours keep on average
// Trades fill at opens, after an hour's first five-minute step. What is random in that step is every symbol's own and
// gone by the close: this share of an hour's variance cannot be hedged with another symbol.
const FILL_NOISE = 11 / 72;
const MARKET_VARIANCE = 1.13 - FILL_NOISE; // with jumps, per unit of the model's market level
const OWN_VARIANCE = 1.38 - FILL_NOISE / 3; // the same for an own level, the scale of a Student shock
const LINKED_VARIANCE = 0.7; // part of the pair's own variance that its shared shocks explain at a correlation of one
const PAIR_SWEEPS = 1;
const OU_EVERY = 2;
const OU_HOLD = 100;
const HEAD_ANCHOR = 220;

// Best weight of one symbol for 0.5 v x^2 - g x + k |x - held| + price |x|: the better of a long and a short position.
function leg(g, v, k, held, price) {
  const side = (h) => held + (h > k ? h - k : h < -k ? h + k : 0) / v;
  const loss = (x) => x * (0.5 * v * x - g) + k * abs(x - held) + price * abs(x);
  const pl = price < 0 ? price * 1.2 : price * 0.8, ps = price < 0 ? price * 0.8 : price * 1.2;
  const long = max(0, side(g - pl - v * held)), short = min(0, side(g + ps - v * held));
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
function bestBook(problem, bonus = GROSS_BONUS, cap = 1.03) {
  const w = bookAt(-bonus, problem);
  if (grossOf(w) <= cap) return w;
  let low = -bonus, high = 1e-4;
  while (grossOf(bookAt(high, problem)) > cap) { low = high; high *= 2; }
  for (let round = 0; round < 14; round++) {
    const price = 0.5 * (low + high);
    if (grossOf(bookAt(price, problem)) > cap) low = price;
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
function outlook(vol, { drift, link }, stressed, fill = FILL_NOISE) {
  const { beta, own, hi, hm } = vol, scale = stressed ? vol.stressed ** 2 : 1 + LASTING_LIFT * (vol.liftNow - 1);
  const ahead = (now) => scale * (LONG_RUN + (1 - LONG_RUN) * now);
  const level = vol.market * ahead(hm), market = (1.13 - fill) * level;
  const idio = own.map((x, i) => (1.38 - fill / 3) * x * ahead(hi[i]) + fill * beta[i] ** 2 * level);
  const shared = LINKED_VARIANCE * link * sqrt(idio[JITOSOL] * idio[SOL]);
  return { beta, market, idio, shared, mu: drift.map((x, i) => x + 0.5 * (idio[i] + beta[i] ** 2 * market)) };
}

// The returns for which `book` would be the best one at no cost, for one unit of risk aversion.
function impliedReturns(book, { beta, market, idio, shared }, k = 1) {
  const pull = market * exposure(book, beta), mu = idio.map((x, i) => k * x * book[i] + pull * beta[i]);
  mu[JITOSOL] += shared * book[SOL];
  mu[SOL] += shared * book[JITOSOL];
  return mu;
}

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook() {
  const vol = createVolatility(), variance = new Float64Array(M);
  let headHeld = new Float64Array(M), held = new Float64Array(M), elapsed = -1, stressed = 0;

  function targetHead(costs, reference) {
    const view = outlook(vol, forecast(vol), stressed), implied = impliedReturns(reference, view);
    const aversion = AVERSION * (stressed ? STRESS_AVERSION : 1) + REFERENCE;
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
    return bestBook({
      mu: view.mu.map((x, i) => x + REFERENCE * implied[i]), v: view.idio.map((x) => aversion * x), k: costs.map((c) => c / hold),
      held: headHeld, beta: view.beta, factor: aversion * view.market, cross: aversion * view.shared,
    });
  }

  function targetAnchored(costs) {
    const pair = readPair(vol), drift = ouDriftAhead(vol);
    const view = outlook(vol, { drift, link: pair.link }, stressed, 0), implied = impliedReturns(headHeld, view, 1.2);
    const aversion = AVERSION * (stressed ? STRESS_AVERSION : 1) + HEAD_ANCHOR;
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = OU_HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
    return bestBook({
      mu: view.mu.map((x, i) => x + HEAD_ANCHOR * implied[i]), v: view.idio.map((x) => aversion * x * (x / 2.5e-5) ** -0.1), k: costs.map((c, i) => c / hold * (view.idio[i] / 2.5e-5) ** 0.2),
      held, beta: view.beta, factor: aversion * view.market, cross: aversion * view.shared,
    }, 8.5e-5);
  }

  return {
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
      const headTick = elapsed === 0 || now !== stressed || hourOfDay % EVERY === 0;
      const ouTick = headTick || hourOfDay % OU_EVERY === 0;
      if (ouTick) {
        stressed = now;
        vol.fit();
        if (headTick) {
          const nextH = targetHead(costs, SYMBOLS.map((s) => book[s] || 0));
          if (nextH.every(Number.isFinite)) headHeld = nextH;
        }
        const nextC = targetAnchored(costs);
        if (nextC.every(Number.isFinite)) for (let i = 0; i < M; i++) held[i] += 1.15 * (nextC[i] - held[i]);
      }
      if (!ouTick) for (let i = 0; i < M; i++) held[i] *= 1;
      return held;
    },
  };
}
