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

/** `observe` takes every closed hour, `decide` returns the target weights, or null before the warm-up is over. */
export function createJointBook() {
  const vol = createVolatility(), variance = new Float64Array(M);
  const hist = Array.from({ length: M }, () => []), histRaw = Array.from({ length: M }, () => []), histMkt = [], histMed = [];
  const zOf = (h, win, skip) => { const end = h.length - skip, n = Math.min(win, end); if (n < 24) return 0; let s = 0, q = 0; for (let t = end - n; t < end; t++) { s += h[t]; q += h[t] * h[t]; } const sd = Math.sqrt(q / n); return sd > 0 ? s / (Math.sqrt(n) * sd) : 0; };
  const oppZ = (zs, zl) => zs * zl < 0 ? Math.min(1, Math.min(Math.abs(zs), Math.abs(zl)) / 1.5) : 0;
  const dead = (o, k, thr) => o < thr ? 0 : k * (o - thr) / (1 - thr);
  const phWin = (i, k, thr, sw, lw, gap) => dead(oppZ(zOf(hist[i], sw, 0), zOf(hist[i], lw, sw + (gap || 0))), k, thr);
  const advOf = (i, win, w) => { const h = histRaw[i], n = Math.min(win, h.length); if (n < 48) return 0.5; let dn = 0, tot = 0; for (let t = h.length - n; t < h.length; t++) { tot += h[t] * h[t]; if (h[t] < 0) dn += h[t] * h[t]; } if (!(tot > 0)) return 0.5; const ds = dn / tot; return w >= 0 ? ds : 1 - ds; };
  const jsOf = (i, win) => { const h = histRaw[i], n = Math.min(win, h.length); if (n < 48) return 0; let rv = 0, bv = 0; for (let t = h.length - n; t < h.length; t++) { rv += h[t] * h[t]; if (t > h.length - n) bv += Math.abs(h[t]) * Math.abs(h[t - 1]); } bv *= Math.PI / 2; return rv > 0 ? Math.max(0, 1 - bv / rv) : 0; };
  let betaCache = { n: -1 };
  const betaResid = (win, clamp) => { const n = histMkt.length, key = win + ':' + clamp; if (betaCache.n === n && betaCache[key]) return betaCache[key]; const L = Math.min(win, n), out = Array.from({ length: M }, () => []); if (L >= 96) { let mm = 0; for (let t = n - L; t < n; t++) mm += histMkt[t]; mm /= L; let vm = 0; for (let t = n - L; t < n; t++) vm += (histMkt[t] - mm) ** 2; for (let i = 0; i < M; i++) { let mi = 0; for (let t = n - L; t < n; t++) mi += histRaw[i][t]; mi /= L; let cv = 0; for (let t = n - L; t < n; t++) cv += (histRaw[i][t] - mi) * (histMkt[t] - mm); let beta = vm > 0 ? cv / vm : 1; if (clamp) beta = Math.max(0, Math.min(2, beta)); for (let t = Math.max(0, n - 800); t < n; t++) out[i].push(histRaw[i][t] - beta * histMkt[t]); } } if (betaCache.n !== n) betaCache = { n }; return betaCache[key] = out; };
  const phBeta = (i, k, thr, sw, lw, win, clamp) => { const h = betaResid(win || 336, clamp)[i]; return dead(oppZ(zOf(h, sw, 0), zOf(h, lw, sw)), k, thr); };
  const wBeta = (xs, ms, ws) => { let sw = 0, sx = 0, sm = 0; for (let t = 0; t < xs.length; t++) { sw += ws[t]; sx += ws[t] * xs[t]; sm += ws[t] * ms[t]; } if (!(sw > 0)) return 1; const mx = sx / sw, mm = sm / sw; let cv = 0, vm = 0; for (let t = 0; t < xs.length; t++) { cv += ws[t] * (xs[t] - mx) * (ms[t] - mm); vm += ws[t] * (ms[t] - mm) ** 2; } return vm > 0 ? cv / vm : 1; };
  let betaECache = { n: -1 };
  const betaEst = (mode, win) => { const n = histMkt.length, key = mode + ':' + win; if (betaECache.n === n && betaECache[key]) return betaECache[key]; const L = Math.min(win, n), out = Array.from({ length: M }, () => []); if (L >= 96) { const mkt = histMkt.slice(n - L), med = histMed.slice(n - L); const absSorted = mkt.map(Math.abs).sort((a, b) => a - b); const medAbs = absSorted[Math.floor(L / 2)], trimAbs = absSorted[Math.floor(L * 0.9)]; const wOf = (t) => mode.startsWith('vw1') ? Math.abs(mkt[t]) : mode === 'vw15' ? Math.pow(Math.abs(mkt[t]), 1.5) : mode === 'vw2' ? mkt[t] * mkt[t] : mode === 'ivw' ? 1 / (Math.abs(mkt[t]) + 1e-4) : mode === 'ew72' ? Math.pow(0.5, (L - 1 - t) / 72) : mode.startsWith('ew168') ? Math.pow(0.5, (L - 1 - t) / 168) : mode === 'down' ? (mkt[t] < 0 ? 1 : 0) : mode === 'up' ? (mkt[t] >= 0 ? 1 : 0) : mode === 'trim' ? (Math.abs(mkt[t]) <= trimAbs ? 1 : 0) : 1; const ws = mkt.map((_, t) => wOf(t)); for (let i = 0; i < M; i++) { const xs = histRaw[i].slice(n - L); let betaAt; if (mode === 'signreg' || mode === 'volreg' || mode === 'volregnow') { const hi = (t) => mode === 'signreg' ? mkt[t] < 0 : Math.abs(mkt[t]) > medAbs; const wHi = mkt.map((_, t) => hi(t) ? 1 : 0), wLo = mkt.map((_, t) => hi(t) ? 0 : 1); const bHi = wBeta(xs, mkt, wHi), bLo = wBeta(xs, mkt, wLo); if (mode === 'volregnow') { const b = Math.abs(mkt[L - 1]) > medAbs ? bHi : bLo; betaAt = () => b; } else betaAt = (mt) => (mode === 'signreg' ? mt < 0 : Math.abs(mt) > medAbs) ? bHi : bLo; } else if (mode === 'loo') { const loo = mkt.map((m, t) => (M * m - xs[t]) / (M - 1)); const b = wBeta(xs, loo, ws); betaAt = () => b; for (let t = Math.max(0, n - 800); t < n; t++) out[i].push(histRaw[i][t] - b * ((M * histMkt[t] - histRaw[i][t]) / (M - 1))); continue; } else if (mode === 'medmkt') { const b = wBeta(xs, med, ws); for (let t = Math.max(0, n - 800); t < n; t++) out[i].push(histRaw[i][t] - b * histMed[t]); continue; } else if (mode === 'medslope') { const rs = []; for (let t = 0; t < L; t++) if (Math.abs(mkt[t]) > medAbs) rs.push(xs[t] / mkt[t]); rs.sort((a, b) => a - b); const b = rs.length ? rs[Math.floor(rs.length / 2)] : 1; betaAt = () => b; } else { let b = wBeta(xs, mkt, ws); const sm = mode.match(/shrink(\d+)$/); if (sm) b *= parseInt(sm[1]) / 100; else if (mode.includes('ad')) { let mx = 0, mm2 = 0; for (let t = 0; t < L; t++) { mx += xs[t]; mm2 += mkt[t]; } mx /= L; mm2 /= L; let cv = 0, vx = 0, vm2 = 0; for (let t = 0; t < L; t++) { cv += (xs[t] - mx) * (mkt[t] - mm2); vx += (xs[t] - mx) ** 2; vm2 += (mkt[t] - mm2) ** 2; } const r2 = vx > 0 && vm2 > 0 ? Math.min(0.999, cv * cv / (vx * vm2)) : 0; const t2 = r2 * (L - 2) / (1 - r2); let f = 0.5; if (mode.endsWith('adr2b')) f = 0.3 + 0.7 * r2; else if (mode.endsWith('adr2')) f = Math.max(0.2, Math.min(1, r2)); else if (mode.endsWith('adsqrt')) f = Math.sqrt(r2); else if (mode.endsWith('adinv')) f = 1 - 0.5 * r2; else if (mode.endsWith('adt36')) f = t2 / (t2 + 36); else if (mode.endsWith('adt225')) f = t2 / (t2 + 225); else if (mode.endsWith('adt100c')) f = Math.max(0.3, Math.min(0.7, t2 / (t2 + 100))); else if (mode.endsWith('adt100s')) f = 0.25 + 0.5 * t2 / (t2 + 100); else if (mode.endsWith('adt100')) f = t2 / (t2 + 100); else if (mode.endsWith('adbeta2')) f = b !== 0 ? Math.max(0.25, Math.min(1, 0.5 / Math.abs(b))) : 1; else if (mode.endsWith('adbeta05')) f = 1 / (1 + 0.5 * Math.abs(b)); else if (mode.endsWith('adbeta2x')) f = 1 / (1 + 2 * Math.abs(b)); else if (mode.endsWith('adbetac')) f = Math.max(0.3, Math.min(0.7, 1 / (1 + Math.abs(b)))); else if (mode.endsWith('adbeta')) f = 1 / (1 + Math.abs(b)); b *= f; } betaAt = () => b; } for (let t = Math.max(0, n - 800); t < n; t++) out[i].push(histRaw[i][t] - betaAt(histMkt[t]) * histMkt[t]); } } if (betaECache.n !== n) betaECache = { n }; return betaECache[key] = out; };
  const phBetaE = (i, k, thr, sw, lw, mode, win) => { const h = betaEst(mode, win || 144)[i]; return dead(oppZ(zOf(h, sw, 0), zOf(h, lw, sw)), k, thr); };
  const sdLeg = (i, win) => { const h = histRaw[i], nn = Math.min(win, h.length); if (nn < 48) return 0; let q = 0; for (let t = h.length - nn; t < h.length; t++) q += h[t] * h[t]; return Math.sqrt(q / nn); };
  const disHist = Array.from({ length: M }, () => []); let dzCache = { n: -1, z: null };
  const disZ = (dis, i) => { if (dzCache.n !== vol.n) { const z = new Array(M).fill(0); for (let j = 0; j < M; j++) { const h = disHist[j], nn = Math.min(336, h.length); if (nn >= 96) { let s = 0, q = 0; for (let t = h.length - nn; t < h.length; t++) { s += h[t]; q += h[t] * h[t]; } const mu = s / nn, sd = Math.sqrt(Math.max(0, q / nn - mu * mu)); z[j] = sd > 0 ? (dis.abs[j] - mu) / sd : 0; } h.push(dis.abs[j]); if (h.length > 800) h.shift(); } dzCache = { n: vol.n, z }; } return dzCache.z[i]; };
  const disHist2 = Array.from({ length: M }, () => []); let dz2Cache = { n: -1, z: null };
  const disZ2 = (dis, i) => { if (dz2Cache.n !== vol.n) { const z = new Array(M).fill(0); for (let j = 0; j < M; j++) { const h = disHist2[j], nn = Math.min(64, h.length); if (nn >= 16) { let s = 0, q = 0; for (let t = h.length - nn; t < h.length; t++) { s += h[t]; q += h[t] * h[t]; } const mu = s / nn, sd = Math.sqrt(Math.max(0, q / nn - mu * mu)); z[j] = sd > 0 ? (dis.abs[j] - mu) / sd : 0; } h.push(dis.abs[j]); if (h.length > 800) h.shift(); } dz2Cache = { n: vol.n, z }; } return dz2Cache.z[i]; };
  let held = new Float64Array(M), elapsed = -1, stressed = 0;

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
      const mr = r.reduce((a, b) => a + b, 0) / M; histMkt.push(mr); if (histMkt.length > 800) histMkt.shift(); { const sr = [...r].sort((a, b) => a - b); histMed.push(sr[Math.floor(M / 2)]); if (histMed.length > 800) histMed.shift(); } for (let i = 0; i < M; i++) { hist[i].push(r[i] - mr); histRaw[i].push(r[i]); if (hist[i].length > 800) { hist[i].shift(); histRaw[i].shift(); } }
      vol.push(hourOfDay, r, variance, ok, edge);
    },
    decide(hourOfDay, costs, book, dis) {
      if (vol.n < WARMUP - 1) return null;
      const now = vol.stress[vol.n - 1];
      elapsed++;
      if (elapsed === 0 || now !== stressed || hourOfDay % EVERY === 0) {
        stressed = now;
        const next = target(costs, SYMBOLS.map((s) => book[s] || 0));
        if (next.every(Number.isFinite)) { const nh = new Float64Array(M); const useBand = grossOf(SYMBOLS.map((s) => book[s] || 0)) > 0.55; for (let i = 0; i < M; i++) { const lim = (i === 0 || i === 2 || i === 6) ? 1 : Math.min(Math.max(0.12, Math.min(0.25, 0.25 - 0.4 * Math.max(0, advOf(i, 168, next[i]) - 0.5))), Math.max(0.18, Math.min(0.25, 0.25 - 0.12 * Math.max(0, jsOf(i, 168) - 0.1)))); let x = Math.max(-lim, Math.min(lim, next[i])); if (!(i === 0 || i === 2 || i === 6)) x *= (1 - Math.min(0.75, ((0.70 * Math.max(0, dis.rel[i] - 0.2)) + (phBetaE(i, 0.2, 0.1, 72, 264, 'shrink50', 144)) + 1.0 * (0.70 * Math.max(0, dis.rel[i] - 0.2)) * (phBetaE(i, 0.2, 0.1, 72, 264, 'shrink50', 144))) + (0.3 * Math.max(0, dis.abs[i] - 0.05)) * (1 + 2.0 * Math.max(0, dis.hzRel[i] - 0.1)))); const dl = x - held[i]; if (useBand && Math.abs(dl) < 2.5 * costs[i]) x = held[i]; nh[i] = x; } held = nh; }
      }
      return held;
    },
  };
}
