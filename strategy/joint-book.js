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
const COST_SLACK = 0.833984375; // extra fraction of each trading cost allowed before a new solve
const AVERSION = 15; // risk aversion per unit of hourly variance
const REFERENCE = 68.75; // the same for the reference book, which keeps the result closer to it than an even share would
const REF_CONF_MIN = 0.85; // reference multiplier at the highest drift confidence
const REF_CONF_MAX = 1.15; // reference multiplier at the lowest drift confidence
const REF_CONF_EMA = 0.140625; // weight of the new valid multiplier at each joint solve
const DRIFT_CONF_MIN = 0.25;
const DRIFT_CONF_MAX = 1.44;
const HOLD = 55; // hours over which a trade has to earn its cost, growing with the cube root of the prefix
const WIND_DOWN = 100; // hours before the end from which trades have less and less time to pay
const STRESS_HOLD = 0.168;
const STRESS_AVERSION = 1.45;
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

// At held, a single gross-cap multiplier must cover every leg's no-trade interval.
// An empty leg may open either way. With spare gross the multiplier must be zero.
function needsSolve({ mu, v, k, held, beta, factor, cross }) {
  const charge = factor * exposure(held, beta);
  let lower = 0, upper = grossOf(held) < 1 ? 0 : Infinity;
  for (let i = 0; i < M; i++) {
    const shared = i === JITOSOL ? cross * held[SOL] : i === SOL ? cross * held[JITOSOL] : 0;
    const gain = mu[i] - v[i] * held[i] - charge * beta[i] - shared;
    const marginal = GROSS_BONUS + (held[i] === 0 ? abs(gain) : Math.sign(held[i]) * gain);
    const band = (1 + COST_SLACK) * k[i];
    lower = max(lower, marginal - band);
    if (held[i] !== 0) upper = min(upper, marginal + band);
    if (lower > upper) return true;
  }
  return false;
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

function referenceFactor(confidence) {
  if (!Number.isFinite(confidence) || confidence < DRIFT_CONF_MIN || confidence > DRIFT_CONF_MAX) return null;
  const high = confidence >= 1;
  const progress = high ? (confidence - 1) / (DRIFT_CONF_MAX - 1) : (1 - confidence) / (1 - DRIFT_CONF_MIN);
  const smooth = progress * progress * (3 - 2 * progress);
  return 1 + ((high ? REF_CONF_MIN : REF_CONF_MAX) - 1) * smooth;
}

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook(readDriftConfidence = () => 1) {
  const vol = createVolatility(), variance = new Float64Array(M);
  let held = new Float64Array(M), elapsed = -1, stressed = 0;
  let smoothedReferenceFactor = null;
  let preview = null;

  // Each accepted push advances n. After the prefix fills, only a committed fit
  // can change the model. Keep hourly book, confidence and costs out of this cache.
  function previewOutlook() {
    if (preview === null || preview.trial.n !== vol.n) {
      const trial = vol.previewFit();
      preview = { trial, view: outlook(trial, forecast(trial), stressed) };
    }
    return preview;
  }

  function target(costs, reference, force) {
    const { trial, view } = previewOutlook(), implied = impliedReturns(reference, view);
    const rawFactor = referenceFactor(readDriftConfidence());
    let nextFactor = smoothedReferenceFactor;
    if (rawFactor !== null) {
      nextFactor = smoothedReferenceFactor === null
        ? rawFactor
        : smoothedReferenceFactor + REF_CONF_EMA * (rawFactor - smoothedReferenceFactor);
    }
    const effectiveReference = REFERENCE * (nextFactor ?? 1);
    const aversion = AVERSION * (stressed ? STRESS_AVERSION : 1) + effectiveReference;
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
    const problem = {
      mu: view.mu.map((signal, index) => signal + effectiveReference * implied[index]),
      v: view.idio.map((value) => aversion * value), k: costs.map((cost) => cost / hold),
      held, beta: view.beta, factor: aversion * view.market, cross: aversion * view.shared,
    };
    if (!force && !needsSolve(problem)) return held;
    const next = bestBook(problem);
    if (!next.every(Number.isFinite)) return held;
    Object.assign(vol, trial);
    preview = null;
    smoothedReferenceFactor = nextFactor;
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
    decide(_hourOfDay, costs, book) {
      if (vol.n < WARMUP - 1) return null;
      const now = vol.stress[vol.n - 1];
      elapsed++;
      const force = elapsed === 0 || now !== stressed;
      stressed = now;
      held = target(costs, SYMBOLS.map((s) => book[s] || 0), force);
      return held;
    },
  };
}
