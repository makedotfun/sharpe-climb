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
function outlook(vol, { drift, link }, stressed, hourOfDay, hold) {
  const { beta, own, hi, hm } = vol;
  // The book is re-read in twelve hours but the cost band keeps much of it for days, so its variance
  // carries the coming half-day's 24-hour profile at half weight in logs, between the next decision's
  // profile and the daily average the fitted levels are quoted at.
  // The shape is a log-variance model, so the coming half-day's profile is averaged in logs
  // (geometric mean); the arithmetic mean of exp() readings is biased up by the hours that spike.
  let profile = 0;
  for (let h = 1; h <= EVERY; h++) profile += Math.log(vol.shape[(hourOfDay + h) % 24]) / EVERY;
  profile = Math.exp(profile);
  // A regime lasts a day to two weeks and the book is held for days, so the variance ahead is a mixture
  // over the regime switching during the hold, not the present regime extrapolated whole. With mean
  // regime life tau, the share of the hold spent after a switch is 1 - (tau/hold)(1 - exp(-hold/tau)),
  // which is the weight on the unconditional level (stress ruling about a quarter of the time); a short
  // stressed hold keeps the present regime, a long calm hold mixes toward unconditional.
  const now = stressed ? vol.stressed ** 2 : 1 + LASTING_LIFT * (vol.liftNow - 1);
  const unconditional = 0.25 * vol.stressed ** 2 + 0.75;
  const mixW = 1 - (168 / hold) * (1 - Math.exp(-hold / 168));
  const scale = Math.sqrt(profile) * ((1 - mixW) * now + mixW * unconditional);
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

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook() {
  const vol = createVolatility(), variance = new Float64Array(M);
  let held = new Float64Array(M), elapsed = -1, stressed = 0, lastDecision = -1e9, pending = false;

  function target(costs, reference, hourOfDay) {
    vol.fit();
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
    const view = outlook(vol, forecast(vol), stressed, hourOfDay, hold), implied = impliedReturns(reference, view);
    const aversion = AVERSION * (stressed ? STRESS_AVERSION : 1) + REFERENCE;
    return bestBook({
      mu: view.mu.map((x, i) => x + REFERENCE * implied[i]), v: view.idio.map((x) => aversion * x), k: costs.map((c) => c / hold),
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
      // An off-schedule stress decision waits until half the decision interval has passed since
      // the last one: a regime reading that flips back within those hours never trades, and one
      // that persists is acted on then, instead of the book chasing single-hour blips round-trip.
      // The same minimum interval binds the scheduled decision, deferred rather than dropped:
      // a scheduled re-read an hour after an off-schedule one mostly re-trades the same book.
      if (hourOfDay % EVERY === 0 && elapsed !== 0 && elapsed - lastDecision < EVERY / 2) pending = true;
      if (elapsed === 0 || ((hourOfDay % EVERY === 0 || pending || now !== stressed) && elapsed - lastDecision >= EVERY / 2)) {
        pending = false;
        stressed = now;
        lastDecision = elapsed;
        const next = target(costs, SYMBOLS.map((s) => book[s] || 0), hourOfDay);
        // Snap the held book to the micro-weight grid it is quoted on: the delivered book is the
        // quantised held book, so the cost band's anchor should be that book exactly, not an
        // unrounded target the market never saw.
        if (next.every(Number.isFinite)) held = next.map((x) => Math.round(x * 1e6) / 1e6);
      }
      return held;
    },
  };
}
