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
const inBand = (x, lo, hi) => x >= lo && x < hi ? 1 : 0;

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

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook() {
  const vol = createVolatility(), variance = new Float64Array(M);
  const histRaw = Array.from({ length: M }, () => []), histMkt = [];
  const zOf = (h, win, skip) => { const end = h.length - skip, n = Math.min(win, end); if (n < 24) return 0; let s = 0, q = 0; for (let t = end - n; t < end; t++) { s += h[t]; q += h[t] * h[t]; } const sd = Math.sqrt(q / n); return sd > 0 ? s / (Math.sqrt(n) * sd) : 0; };
  const oppZ = (zs, zl) => zs * zl < 0 ? Math.min(1, Math.min(Math.abs(zs), Math.abs(zl)) / 1.5) : 0;
  const dead = (o, k, thr) => o < thr ? 0 : k * (o - thr) / (1 - thr);
  const advOf = (i, win, w) => { const h = histRaw[i], n = Math.min(win, h.length); if (n < 48) return 0.5; let dn = 0, tot = 0; for (let t = h.length - n; t < h.length; t++) { tot += h[t] * h[t]; if (h[t] < 0) dn += h[t] * h[t]; } if (!(tot > 0)) return 0.5; const ds = dn / tot; return w >= 0 ? ds : 1 - ds; };
  const jsOf = (i, win) => { const h = histRaw[i], n = Math.min(win, h.length); if (n < 48) return 0; let rv = 0, bv = 0; for (let t = h.length - n; t < h.length; t++) { rv += h[t] * h[t]; if (t > h.length - n) bv += Math.abs(h[t]) * Math.abs(h[t - 1]); } bv *= Math.PI / 2; return rv > 0 ? Math.max(0, 1 - bv / rv) : 0; };
  // Residuals after removing half the trailing 144h market beta (shrunk beta).
  let residCache = { n: -1, out: null };
  const shrunkResid = () => {
    const n = histMkt.length;
    if (residCache.n === n) return residCache.out;
    const L = Math.min(144, n), out = Array.from({ length: M }, () => []);
    if (L >= 96) {
      const mkt = histMkt.slice(n - L);
      for (let i = 0; i < M; i++) {
        const xs = histRaw[i].slice(n - L);
        let sx = 0, sm = 0;
        for (let t = 0; t < L; t++) { sx += xs[t]; sm += mkt[t]; }
        const mx = sx / L, mm = sm / L;
        let cv = 0, vm = 0;
        for (let t = 0; t < L; t++) { cv += (xs[t] - mx) * (mkt[t] - mm); vm += (mkt[t] - mm) ** 2; }
        const b = (vm > 0 ? cv / vm : 1) * 0.5;
        for (let t = Math.max(0, n - 800); t < n; t++) out[i].push(histRaw[i][t] - b * histMkt[t]);
      }
    }
    residCache = { n, out };
    return out;
  };
  const phBetaE = (i) => dead(oppZ(zOf(shrunkResid()[i], 72, 0), zOf(shrunkResid()[i], 264, 72)), 0.2, 0.1);
  let held = new Float64Array(M), elapsed = -1, stressed = 0;
  // Extra shrink on switch (non-scheduled) decisions: challenger far from
  // its own EMA, horizon-relative gap large, or adverse trailing flow.
  const switchShrink = (i, hourOfDay, dis, next) => hourOfDay % 12 === 0 ? 0
    : 0.04 * (dis.emaAbs[i] > 0.09 ? 1 : 0) + 0.04 * (dis.hzRel[i] > 0.4 ? 1 : 0)
      + 0.06 * Math.max(0, advOf(i, 109, next[i]) - 0.5);
  // Afternoon/evening leg cap and extra shrink, by hour of day.
  const capOf = (hourOfDay) => hourOfDay >= 18 ? 0.4 : hourOfDay >= 13 ? 0.27 : 0.25;
  const dayShrink = (hourOfDay) => hourOfDay >= 18 ? 0.06 : hourOfDay >= 13 ? 0.0525 : 0;
  // Long gross minus short gross of the target book.
  const imbalance = (next) => next.reduce((a, b) => a + Math.max(0, b), 0)
    - next.reduce((a, b) => a + Math.max(0, -b), 0);
  // Extra shrink when the target book is one-sided.
  const imbalanceShrink = (next) => Math.abs(imbalance(next)) > 0.25 ? 0.11 : 0;
  // Extra shrink when the target book points away from the reference book.
  const bookCosine = (next, book) => {
    const ref = SYMBOLS.map((sym) => book[sym] || 0);
    const dot = next.reduce((a, b, j) => a + b * ref[j], 0);
    const norms = Math.sqrt(next.reduce((a, b) => a + b * b, 0)
      * ref.reduce((a, b) => a + b * b, 0) + 1e-12);
    return dot / norms;
  };
  const bookCosineShrink = (next, book) => bookCosine(next, book) < 0.5
    ? 0.06 : 0;
  // Relief for dominant-side legs when the target book points away
  // from the reference book: those legs already carry the cosine
  // shrink, so give back part of it on the side the book leans to.
  const dominantSideRelief = (next, book, i) => bookCosine(next, book) < 0.5
    && next[i] * imbalance(next) > 0 ? -0.06 : 0;
  // Extra shrink when the target book's leg signs are lopsided.
  const signCountShrink = (next) => Math.abs(
    next.filter((v) => v > 0.02).length
    - next.filter((v) => v < -0.02).length) >= 4 ? 0.09 : 0;
  // Extra shrink when at least four target legs grow beyond 1.5x held.
  const growCountShrink = (next) => next.filter((v, j) => Math.abs(v)
    > 1.5 * Math.abs(held[j]) && Math.abs(held[j]) > 0.02).length >= 4
    ? 0.05 : 0;
  // Extra shrink when at most three legs share the reference sign.
  const bookDisagreeShrink = (next, book) => next.filter((v, j) => v
    * (book[SYMBOLS[j]] || 0) > 0).length <= 3 ? 0.06 : 0;
  // Extra shrink on a leg that itself sits more than 0.1 away from
  // the reference book when at least four held legs do: broad drift
  // from the reference, charged only to the drifted legs.
  const heldBookDriftShrink = (book, i) => held.filter((v, j) => Math.abs(v
    - (book[SYMBOLS[j]] || 0)) > 0.1).length >= 4
    && Math.abs(held[i] - (book[SYMBOLS[i]] || 0)) > 0.1 ? 0.04 : 0;
  // Extra shrink when the target book contracts gross against held.
  const grossContractShrink = (next) => grossOf(held) - grossOf(next)
    > 0.09 ? 0.055 : 0;
  // Extra shrink when challenger/EMA sign disagreements carry more
  // than 0.25 of target gross: the slow challenger trend disagrees
  // with the target book in the legs that matter most.
  const emaSignWeightedShrink = (dis, next) => dis.emaSgn.reduce(
    (a, b, j) => a + b * Math.abs(next[j]), 0) > 0.25 ? 0.045 : 0;
  // Extra shrink when the challenger/head sign disagreements carry
  // more than 0.2 of target gross: disagreement concentrated in the
  // legs that matter most.
  const signWeightedShrink = (dis, next) => dis.sgn.reduce((a, b, j) => a
    + b * Math.abs(next[j]), 0) > 0.2 ? 0.05 : 0;
  // Narrower deadband for dominant-side non-fee legs when one-sided.
  // Extra shrink when long legs carry more than 72% of target
  // gross: a one-sided long book is trusted less.
  const longShareShrink = (next) => next.reduce((a, b) => a
    + Math.max(0, b), 0) > 0.72 * grossOf(next) ? 0.03 : 0;
  // Extra shrink on a dominant-side leg whose sign disagrees with
  // the challenger book: the leg carrying the book's lean is the
  // one the challenger disputes. The charge grows with the leg's
  // own size, so a large disputed leg pays more than a small one.
  const dominantSignShrink = (dis, next, i) => next[i]
    * imbalance(next) > 0
    ? dis.sgn[i] * (0.035 + 0.1 * Math.abs(next[i])) : 0;
  // Extra shrink on a dominant-side leg whose sign disagrees with
  // both the challenger book and the reference book: the leg
  // carrying the book's lean is disputed by both other opinions.
  const dominantBookDisagreeShrink = (dis, next, book, i) => next[i]
    * imbalance(next) > 0 && next[i] * (book[SYMBOLS[i]] || 0) <= 0
    ? 0.035 * dis.sgn[i] : 0;
  // Extra shrink growing with how far a leg sits from the
  // reference book beyond 0.105: the further the target leg
  // strays from the reference opinion, the less of it is
  // trusted, and more so when the target book's gross is at
  // least 0.5, where a stray leg carries more of the book.
  const bookDistanceShrink = (next, book, i) => (grossOf(next) >= 0.5
    ? 0.14 : 0.11)
    * Math.max(0, Math.abs(next[i] - (book[SYMBOLS[i]] || 0)) - 0.105);
  // Extra shrink on a brand-new dominant-side leg of middling
  // size opened while the target book's gross is low: a fresh
  // leg carrying the book's lean, with nothing held behind it,
  // is trusted less until it has survived a decision or two,
  // and the charge grows with the square of how far the gross
  // sits below 0.45, so only a really quiet book pays much.
  const newLegShrink = (next, i) => Math.abs(held[i]) <= 0.005
    && Math.abs(next[i]) > 0.05 && Math.abs(next[i]) <= 0.0875
    && grossOf(next) < 0.45 && next[i] * imbalance(next) > 0
    ? 0.055 + 2.0 * (0.45 - grossOf(next)) ** 2 : 0;
  // Extra shrink on a leg that flips sign against a held leg
  // of real size while landing on the side the target book
  // leans to: reversing into the crowd is trusted less than
  // reversing against it.
  const flipDominantShrink = (next, i) => next[i] * held[i] < 0
    && Math.abs(held[i]) > 0.05 && next[i] * imbalance(next) > 0
    ? 0.04 : 0;
  // Extra shrink on the largest target leg when it sits against
  // the book's lean and the challenger disputes its sign.
  const topLegDisagreeShrink = (dis, next, i) => Math.abs(next[i])
    >= Math.max(...Array.from(next, (v) => Math.abs(v)))
    && next[i] * imbalance(next) < 0 ? 0.05 * dis.sgn[i] : 0;
  const smallFlipShrink = (next, i) => (next[i] * held[i] < 0
    && Math.abs(held[i]) > 0.02 && Math.abs(held[i]) <= 0.05
    && next[i] * imbalance(next) !== 0 ? 0.03 : 0)
    + (next[i] * held[i] < 0 && Math.abs(held[i]) > 0.02 && Math.abs(held[i]) <= 0.06 && next[i] * imbalance(next) < 0 ? 0.02 : 0);
  // Extra shrink on the second-largest disputed leg; if its EMA
  // disputes it too, charge grows with gross, top-two and
  // largest-leg share, and more when it nearly ties the largest.
  const secondLegDisagreeShrink = (dis, next, i) => {
    const sizes = Array.from(next, (v) => Math.abs(v)).sort((a, b) => b - a);
    return Math.abs(next[i]) >= sizes[1] && Math.abs(next[i]) < sizes[0]
      ? dis.sgn[i] * (0.03 * (1 + dis.emaSgn[i]) + dis.emaSgn[i] * (0.24 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) + 0.32 * Math.abs(next[i]) / Math.max(sizes[0] + sizes[1], 1e-9) + 0.24 * Math.abs(next[i]) / Math.max(sizes[0], 1e-9) + (sizes[1] > 0.8 * sizes[0] ? 0.24 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) : 0))) : 0;
  };
  // Third-largest leg disputed by challenger and EMA pays by gross share and turnover share.
  const thirdLegDisagreeShrink = (dis, next, i) => {
    const sizes = Array.from(next, (v) => Math.abs(v)).sort((a, b) => b - a);
    return Math.abs(next[i]) >= sizes[2] && Math.abs(next[i]) < sizes[1] && dis.emaSgn[i] === 1 ? (0.64 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) + 0.96 * Math.abs(next[i] - held[i]) / Math.max(next.reduce((a, b, j) => a + Math.abs(b - held[j]), 0), 1e-9)) * dis.sgn[i] : 0;
  };
  const disagreementCountShrink = (dis, next, i) => dis.sgn.reduce((a, b) => a + b, 0) >= 5 && next[i] * imbalance(next) > 0 ? 0.03 : 0;
  const deadbandWidth = (i, next) => {
    if (i === 0 || i === 2 || i === 6) return 2.5;
    const diff = imbalance(next);
    return Math.abs(diff) > 0.27 && next[i] * diff > 0 ? 2.0 : 2.5;
  };

  function target(costs, reference) {
    vol.fit();
    const view = outlook(vol, forecast(vol), stressed), implied = impliedReturns(reference, view);
    const aversion = AVERSION * (stressed ? STRESS_AVERSION : 1) + REFERENCE;
    const left = min(1, max(0.1, (WINDOW - elapsed) / WIND_DOWN));
    const hold = HOLD * cbrt((vol.n + 1) / WARMUP) * left * (stressed ? STRESS_HOLD : 1);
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
      const mr = r.reduce((a, b) => a + b, 0) / M; histMkt.push(mr); if (histMkt.length > 800) histMkt.shift(); for (let i = 0; i < M; i++) { histRaw[i].push(r[i]); if (histRaw[i].length > 800) histRaw[i].shift(); }
      vol.push(hourOfDay, r, variance, ok, edge);
    },
    decide(hourOfDay, costs, book, dis) {
      if (vol.n < WARMUP - 1) return null;
      const now = vol.stress[vol.n - 1];
      elapsed++;
      if (elapsed === 0 || now !== stressed || hourOfDay % EVERY === 0) {
        stressed = now;
        const next = target(costs, SYMBOLS.map((s) => book[s] || 0));
        if (next.every(Number.isFinite)) { const nh = new Float64Array(M); const useBand = hourOfDay >= 13 ? grossOf(next) > 0.5 : grossOf(SYMBOLS.map((s) => book[s] || 0)) > 0.555; for (let i = 0; i < M; i++) { const cap = capOf(hourOfDay); const lim = (i === 0 || i === 2 || i === 6) ? 1 : Math.min(Math.max(0.15, Math.min(cap, cap - 0.17 * Math.max(0, advOf(i, 109, next[i]) - 0.5))), Math.max(0.16, Math.min(cap, cap - 0.18 * Math.max(0, jsOf(i, 90) - 0.1)))); let x = Math.max(-lim, Math.min(lim, next[i])); if (!(i === 0 || i === 2 || i === 6)) x *= (1 - Math.min(0.55, ((0.70 * Math.max(0, dis.rel[i] - 0.2)) + (phBetaE(i)) + 1.0 * (0.70 * Math.max(0, dis.rel[i] - 0.2)) * (phBetaE(i))) + (0.48 * Math.max(0, dis.abs[i] - 0.05)) * (1 + 2.0 * Math.max(0, dis.hzRel[i] - 0.2)) + 0.12 * (next[i] * held[i] < 0 ? 1 : 0) + 0.08 * (Math.abs(next[i]) < 0.55 * Math.abs(held[i]) ? 1 : 0) + 0.035 * inBand(next[i], 0.55 * held[i], held[i] - 0.025) + 0.04 * inBand(next[i], 0.25 * held[i], 0.55 * held[i]) + dayShrink(hourOfDay) + imbalanceShrink(next) + bookCosineShrink(next, book) + signCountShrink(next) + growCountShrink(next) + bookDisagreeShrink(next, book) + heldBookDriftShrink(book, i) + signWeightedShrink(dis, next) + grossContractShrink(next) + emaSignWeightedShrink(dis, next) + longShareShrink(next) + dominantSignShrink(dis, next, i) + dominantBookDisagreeShrink(dis, next, book, i) + bookDistanceShrink(next, book, i) + newLegShrink(next, i) + flipDominantShrink(next, i) + smallFlipShrink(next, i) + topLegDisagreeShrink(dis, next, i) + secondLegDisagreeShrink(dis, next, i) + thirdLegDisagreeShrink(dis, next, i) + disagreementCountShrink(dis, next, i) + dominantSideRelief(next, book, i) + switchShrink(i, hourOfDay, dis, next))); const dl = x - held[i]; if (useBand && Math.abs(dl) < deadbandWidth(i, next) * costs[i]) x = held[i]; nh[i] = x; } held = nh; }
      }
      return held;
    },
  };
}
