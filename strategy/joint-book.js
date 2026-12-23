// The final book out of two opinions about the coming days: the reference book of the other sleeves, read as the expected
// returns for which it would be the right book under this risk model, and the forecast read off the whole prefix (drifts
// with their phases, JITOSOL's way back to SOL). Both go into one mean-variance problem, so costs, the gross limit and the
// hedge are settled once, on the result. A third, smaller opinion joins the forecast only while its own shadow book is
// earning: symbols that have drifted far from their slow fair value over the last days are expected to come partway back.
import { driftAhead } from './drift-phases.js';
import { JITOSOL, readPair, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';
import { barVariance, createVolatility } from './volatility.js';

const { abs, cbrt, max, min, sqrt } = Math;
const M = SYMBOLS.length;
const WARMUP = 168;
const WINDOW = 504; // scored hours
const EVERY = 12; // hours between two decisions, besides the switches of the stress regime
const AVERSION = 34; // risk aversion per unit of hourly variance
const REFERENCE = 55; // the same for the reference book, which keeps the result closer to it than an even share would
const HOLD = 44; // hours over which a trade has to earn its cost, growing with the cube root of the prefix
const WIND_DOWN = 100; // hours before the end from which trades have less and less time to pay
const STRESS_HOLD = 0.28;
const STRESS_AVERSION = 1.3;
const GROSS_BONUS = 4.1e-5; // per hour and unit of gross: fills the book where it adds least risk
const REV_HL = 72; // half-life in hours of the fair-value average of log prices
const REV_SCALE = 1 / 288; // expected hourly log return per unit of log deviation from fair value, before the gate
const REV_CAP = 0.06; // log deviation beyond this earns no more expected return
const REV_SHADOW_DECAY = 0.994; // hourly decay of the fair-value shadow book's earnings and their square
const REV_STRESS = 0.2; // what is left of the fair-value opinion while the market is stressed
const REV_MIN_HOURS = 96; // shadow hours before the fair-value opinion may enter at all
const REV_ALPHA = 1 - 2 ** (-1 / REV_HL);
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
const clip = (x, lo, hi) => min(hi, max(lo, x));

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

// Fair value per symbol: a slow average of log prices. The opinion is the deviation from it, demeaned over the six
// symbols other than JITOSOL and SOL (the pair already prices their way back to each other), so a market-wide move
// against the average is not read as six mispricings. Whether the opinion enters at all is decided by a shadow book
// that holds the gross-one tilt against the deviation and is scored on the hours after each tilt is formed.
function createFairValue() {
  return {
    ema: null, dev: new Float64Array(M), tilt: new Float64Array(M),
    shadowPnl: 0, shadowVar: 0, shadowN: 0, seen: false,
  };
}

// One closed hour, in causal order: the tilt formed at the previous close earns this hour's returns r first; only then
// is the deviation read off this close against the average through the previous close, the next tilt formed from it,
// and the average moved toward this close. Nothing here uses an hour that has not closed.
function observeFairValue(fv, logClose, r) {
  if (!fv.ema) fv.ema = Float64Array.from(logClose);
  if (fv.seen) {
    let sr = 0;
    for (let i = 0; i < M; i++) sr += fv.tilt[i] * r[i];
    fv.shadowPnl = REV_SHADOW_DECAY * fv.shadowPnl + sr;
    fv.shadowVar = REV_SHADOW_DECAY * fv.shadowVar + sr * sr;
    fv.shadowN++;
  }
  let mean = 0, count = 0;
  for (let i = 0; i < M; i++) {
    if (i === JITOSOL || i === SOL) continue;
    fv.dev[i] = logClose[i] - fv.ema[i];
    mean += fv.dev[i];
    count++;
  }
  mean /= count;
  let gross = 0;
  for (let i = 0; i < M; i++) {
    if (i === JITOSOL || i === SOL) { fv.dev[i] = 0; continue; }
    fv.dev[i] -= mean;
    gross += abs(fv.dev[i]);
  }
  for (let i = 0; i < M; i++) fv.tilt[i] = gross > 0 ? -fv.dev[i] / gross : 0;
  for (let i = 0; i < M; i++) fv.ema[i] += REV_ALPHA * (logClose[i] - fv.ema[i]);
  fv.seen = true;
}

// The fair-value opinion as expected hourly log returns, from the latest closed hour's deviation. The gate is the
// shadow book's decayed t-statistic: shut below 0.75, fully open at 2.25, and shut for the first REV_MIN_HOURS
// shadow hours whatever the statistic says. In stress only REV_STRESS of it is left, as with the pair's drift.
function fairValueMu(fv, stressed) {
  const t = fv.shadowPnl / sqrt(fv.shadowVar + 1e-12);
  const gate = fv.shadowN < REV_MIN_HOURS ? 0 : clip((t - 0.75) / 1.5, 0, 1);
  const scale = gate * REV_SCALE * (stressed ? REV_STRESS : 1);
  return Array.from(fv.dev, (d) => scale * clip(-d, -REV_CAP, REV_CAP));
}

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook() {
  const vol = createVolatility(), variance = new Float64Array(M), fv = createFairValue();
  let held = new Float64Array(M), elapsed = -1, stressed = 0;

  function target(costs, reference) {
    vol.fit();
    const view = outlook(vol, forecast(vol), stressed), implied = impliedReturns(reference, view);
    const aversion = AVERSION * (stressed ? STRESS_AVERSION : 1) + REFERENCE;
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
    const revMu = fairValueMu(fv, stressed);
    return bestBook({
      mu: view.mu.map((x, i) => x + REFERENCE * implied[i] + revMu[i]), v: view.idio.map((x) => aversion * x), k: costs.map((c) => c / hold),
      held, beta: view.beta, factor: aversion * view.market, cross: aversion * view.shared,
    });
  }

  return {
    // seen: hour of the day, log returns r, whether the bars are whole, and the common switch of the pools' depth
    observe(hour, logClose, { r, ok, edge, hour: hourOfDay }) {
      observeFairValue(fv, logClose, r);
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
        if (next.every(Number.isFinite)) held = next;
      }
      return held;
    },
  };
}
