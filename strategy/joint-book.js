// The final book out of two opinions, settled in one mean-variance problem.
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
// Trades fill at opens; this share of an hour's variance is each symbol's own, unhedgeable.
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

// All legs against one exposure charge; JITOSOL and SOL also settle their shared shocks.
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
  let held = new Float64Array(M), elapsed = -1, stressed = 0, lastDrift = null;
  // Extra shrink on switch decisions: challenger far from EMA, horizon gap, adverse flow.
  const switchShrink = (i, hourOfDay, dis, next) => hourOfDay % 12 === 0 ? 0
    : 0.04 * (dis.emaAbs[i] > 0.09 ? 1 : 0) + 0.04 * (dis.hzRel[i] > 0.4 ? 1 : 0)
      + 0.06 * Math.max(0, advOf(i, 109, next[i]) - 0.5);
  // Leg cap by hour of day; before 13:00 it also depends on the leg, stress, agreement with the reference book, the dominant side and target gross.
  const bookAgree = (i, next, book) => next[i] * (book[SYMBOLS[i]] || 0) > 0;
  const domSide = (i, next) => next[i] * imbalance(next) > 0; const zOk7 = (next, thr) => zOf(histRaw[7], 168, 0) * next[7] > 0 && abs(zOf(histRaw[7], 168, 0)) > thr;
  const amCapB = (i, stressed, next, book) => i === 3 ? bookAgree(i, next, book) && domSide(i, next) ? next[3] * next[4] > 0 ? 0.23 : next[3] * next[7] <= 0 ? 0.2 : 0.21 : grossOf(next) > 0.5 ? 0.2 : stressed ? 0.2 : 0.225 : i === 4 ? grossOf(next) > 0.5 ? 0.195 : 0.23 : stressed ? 0.2 : 0.225;
  const amCap7 = (next, book) => phBetaE(7) === 0 && Math.abs(imbalance(next)) <= 0.09 && zOk7(next, 1) ? 0.41 : phBetaE(7) > 0 && Math.abs(imbalance(next)) <= 0.06 ? phBetaE(5) === 0 ? min(0.44, 1.5 * abs(held[7])) : domSide(7, next) && Math.abs(next[7]) > 0.15 && zOk7(next, 1.5) ? 0.42 : 0.34 : domSide(7, next) ? Math.abs(next[7]) > 0.15 ? Math.abs(imbalance(next)) <= 0.06 ? zOk7(next, 1.5) ? 0.42 : phBetaE(5) === 0 ? min(0.44, 1.5 * abs(held[7])) : 0.4 : Math.abs(imbalance(next)) <= 0.12 ? vol.beta[7] > 1.3 ? 0.34 : vol.beta[7] < 0.9 ? 0.4 : min(0.4, 1.5 * abs(held[7])) : hiCap7() : 0.24875 : amCapB(7, stressed, next, book);
  const amCap = (i, stressed, next, book) => i === 5 ? bookAgree(i, next, book) ? phBetaE(i) > 0 && [1, 3, 4, 5, 7].every((j) => phBetaE(i) >= phBetaE(j)) ? min(0.24, 1.5 * abs(held[i])) : phBetaE(i) > 0.15 ? 0.225 : phBetaE(i) > 0 ? 0.255 : 0.29 : 0.25 : i === 7 && bookAgree(i, next, book) ? amCap7(next, book) : i === 1 && bookAgree(i, next, book) ? domSide(i, next) ? 0.25 : 0.24 : amCapB(i, stressed, next, book);
  const capOf = (hourOfDay, i, stressed, next, book) => hourOfDay < 13 && i === 7 && bookAgree(i, next, book) && Math.abs(next[i]) > 0.15 && Math.abs(imbalance(next)) > 0.15 && phBetaE(i) === 0 && next[i] * streakSum(i) > 0 && Math.abs(streakSum(i)) >= 8 ? Math.min(0.53, 1.5 * Math.abs(held[i])) : hourOfDay >= 18 ? 0.4 : hourOfDay >= 13 ? i === 3 ? hourOfDay >= 15 ? 0.34 : 0.32 : 0.27 : amCap(i, stressed, next, book);
  const dayShrink = (hourOfDay) => hourOfDay >= 18 ? 0.06 : hourOfDay >= 13 ? 0.0525 : 0;
  // Long gross minus short gross of the target book.
  const imbalance = (next) => next.reduce((a, b) => a + Math.max(0, b), 0)
    - next.reduce((a, b) => a + Math.max(0, -b), 0);
  // Extra shrink when the target book is one-sided.
  const imbalanceShrink = (next) => Math.abs(imbalance(next)) > 0.25 ? 0.11 : 0; const hiCap7 = () => phBetaE(7) === 0 ? min(0.405, 1.5 * abs(held[7])) : 0.33; const otherSameRelief = (next, i) => next[i] * next.reduce((a, b, j) => a + (j === i ? 0 : b), 0) > 0 && Math.abs(next[i]) > 0.1 ? -0.03 : 0; const relRankShrink = (dis, i) => dis.rel.filter((v) => v > dis.rel[i]).length === 0 && dis.rel[i] > 0.4 ? 0.03 : 0; const streakSum = (i) => histRaw[i].slice(-12).reduce((a, b) => a + Math.sign(b), 0); const streakRelief = (next, i) => i !== 7 && i !== 4 && next[i] * streakSum(i) > 0 && Math.abs(streakSum(i)) >= 8 ? Math.abs(held[i]) < 0.03 ? -0.01 : Math.abs(held[i]) >= 0.18 ? -0.035 : -0.03 : 0; const rzJumpRelief = (next, i) => (Math.abs(next[i] - held[i]) > 0.2 && next[i] * imbalance(next) > 0 ? -0.0275 : 0) + (next[i] * zOf(shrunkResid()[i], 48, 0) > 0.9 && Math.abs(next[i]) > 0.1 ? -0.0175 : 0); const volVolShrink = (next, i) => ((h) => { const s = h.slice(-96); if (s.length < 96) return 0; let my = 0; for (const v of s) my += Math.abs(v); my /= 96; if (!(my > 0)) return 0; let q = 0; for (const v of s) q += (Math.abs(v) - my) ** 2; return Math.sqrt(q / 96) / my; })(histRaw[i]) < 0.7 && Math.abs(next[i]) > 0.1 ? 0.03 : 0; const medianGapShrink = (next, i) => ((h) => { const s = h.slice(-72); if (s.length < 72) return 0; const so = [...s].sort((a, b) => a - b); const med = (so[35] + so[36]) / 2; let my = 0; for (const v of s) my += v; my /= 72; let q = 0; for (const v of s) q += (v - my) ** 2; const sd = Math.sqrt(q / 72); return sd > 0 ? (my - med) / sd : 0; })(histRaw[i]) < -0.1 && next[i] < 0 && Math.abs(next[i]) > 0.1 ? 0.03 : 0; const dispersionShrink = (next, i) => ((H) => { const cs = H.map((h) => h.slice(-48).reduce((a, b) => a + b, 0)); let my = 0; for (const v of cs) my += v; my /= cs.length; let q = 0, ma = 0; for (const v of cs) { q += (v - my) ** 2; ma += Math.abs(v); } ma /= cs.length; return ma > 0 ? Math.sqrt(q / cs.length) / ma : 1; })(histRaw) > 1.7 && next[i] * imbalance(next) > 0 && Math.abs(next[i]) > 0.05 ? 0.04 : 0; const semivarRelief = (next, i) => ((h) => { const s = h.slice(-72); if (s.length < 72) return 0.5; let my = 0; for (const v of s) my += v; my /= 72; let dn = 0, tot = 0; for (const v of s) { const d = v - my; tot += d * d; if (d < 0) dn += d * d; } return tot > 0 ? dn / tot : 0.5; })(histRaw[i]) > 0.7 && next[i] < 0 && Math.abs(next[i]) > 0.1 ? -0.06 : 0; const betaLoShrink = (next, i) => ((H) => { const s = H[i].slice(-72); if (s.length < 72) return 1; const bk = new Array(72).fill(0); for (const h of H) { const o = h.slice(-72); if (o.length < 72) return 1; for (let t = 0; t < 72; t++) bk[t] += o[t] / H.length; } let my = 0, mb = 0; for (let t = 0; t < 72; t++) { my += s[t]; mb += bk[t]; } my /= 72; mb /= 72; let c = 0, q = 0; for (let t = 0; t < 72; t++) { c += (s[t] - my) * (bk[t] - mb); q += (bk[t] - mb) ** 2; } return q > 0 ? c / q : 1; })(histRaw) < 0.5 && Math.abs(next[i]) > 0.1 ? 0.03 : 0; const dsrShrink = (next, i) => ((h) => { const s = h.slice(-72); if (s.length < 72) return 1; let my = 0; for (const v of s) my += v; my /= 72; let dn = 0, up = 0; for (const v of s) { const d = v - my; if (d < 0) dn += d * d; else up += d * d; } return up > 0 ? dn / up : 1; })(histRaw[i]) > 1.5 && next[i] * imbalance(next) > 0 ? -0.02 : 0; const tovShrink = (next, i) => Math.abs(next[i] - held[i]) * (((H) => { const s = H[i].slice(-72); if (s.length < 72) return 1; const bk = new Array(72).fill(0); for (const h of H) { const o = h.slice(-72); if (o.length < 72) return 1; for (let t = 0; t < 72; t++) bk[t] += o[t] / H.length; } let my = 0, mb = 0; for (let t = 0; t < 72; t++) { my += s[t]; mb += bk[t]; } my /= 72; mb /= 72; let qs = 0, qb = 0; for (let t = 0; t < 72; t++) { qs += (s[t] - my) ** 2; qb += (bk[t] - mb) ** 2; } return qb > 0 ? Math.sqrt(qs / qb) : 1; })(histRaw)) > 0.45 && Math.abs(next[i]) > 0.1 ? 0.015 : 0; const rcmShrink = (next, i) => ((H) => { const cs = H.map((h) => h.slice(-72)); if (cs.some((o) => o.length < 72)) return 0; const bk = new Array(72).fill(0); for (const o of cs) for (let t = 0; t < 72; t++) bk[t] += o[t] / H.length; let mb = 0; for (let t = 0; t < 72; t++) mb += bk[t]; mb /= 72; let qb = 0; for (let t = 0; t < 72; t++) qb += (bk[t] - mb) ** 2; const R = cs.map((o) => { let my = 0; for (let t = 0; t < 72; t++) my += o[t]; my /= 72; let c = 0; for (let t = 0; t < 72; t++) c += (o[t] - my) * (bk[t] - mb); const beta = qb > 0 ? c / qb : 1; const al = my - beta * mb; return o.map((v, t) => v - al - beta * bk[t]); }); const s = R[i]; const cr = (o) => { let ma = 0, m2 = 0; for (let t = 0; t < 72; t++) { ma += s[t]; m2 += o[t]; } ma /= 72; m2 /= 72; let c = 0, qa = 0, q2 = 0; for (let t = 0; t < 72; t++) { c += (s[t] - ma) * (o[t] - m2); qa += (s[t] - ma) ** 2; q2 += (o[t] - m2) ** 2; } return qa > 0 && q2 > 0 ? c / Math.sqrt(qa * q2) : 0; }; let mx = -1; for (let j = 0; j < H.length; j++) { if (j === i) continue; const r = cr(R[j]); if (r > mx) mx = r; } return mx; })(histRaw) > 0.6 && next[i] * imbalance(next) > 0 ? -0.02 : 0; const dsr2Shrink = (next, i) => ((h) => { const s = h.slice(-72); if (s.length < 72) return 1; let my = 0; for (const v of s) my += v; my /= 72; let dn = 0, up = 0; for (const v of s) { const d = v - my; if (d < 0) dn += d * d; else up += d * d; } return up > 0 ? dn / up : 1; })(histRaw[i]) > 1.5 && Math.abs(next[i]) > 0.1 ? 0.011 : 0; const corrstabShrink = (next, i) => ((H) => { const s = H[i].slice(-72); if (s.length < 72) return 0; const bk = new Array(72).fill(0); for (const h of H) { const o = h.slice(-72); if (o.length < 72) return 0; for (let t = 0; t < 72; t++) bk[t] += o[t] / H.length; } const cr = (lo, hi) => { let ma = 0, mbb = 0; for (let t = lo; t < hi; t++) { ma += s[t]; mbb += bk[t]; } ma /= (hi - lo); mbb /= (hi - lo); let c = 0, qa = 0, qb = 0; for (let t = lo; t < hi; t++) { c += (s[t] - ma) * (bk[t] - mbb); qa += (s[t] - ma) ** 2; qb += (bk[t] - mbb) ** 2; } return qa > 0 && qb > 0 ? c / Math.sqrt(qa * qb) : 0; }; return Math.abs(cr(36, 72) - cr(0, 36)); })(histRaw) > 0.4 && next[i] * imbalance(next) > 0 ? -0.02 : 0; const tailShrink = (next, i) => ((H) => { const s = H[i].slice(-72); if (s.length < 72) return 0; const bk = new Array(72).fill(0); for (const h of H) { const o = h.slice(-72); if (o.length < 72) return 0; for (let t = 0; t < 72; t++) bk[t] += o[t] / H.length; } const ab = bk.map((v) => Math.abs(v)).sort((a, b) => a - b); const thr = ab[54]; let n = 0, ma = 0, mbb = 0; for (let t = 0; t < 72; t++) if (Math.abs(bk[t]) >= thr) { n++; ma += s[t]; mbb += bk[t]; } if (n < 8) return 0; ma /= n; mbb /= n; let c = 0, qa = 0, qb = 0; for (let t = 0; t < 72; t++) if (Math.abs(bk[t]) >= thr) { c += (s[t] - ma) * (bk[t] - mbb); qa += (s[t] - ma) ** 2; qb += (bk[t] - mbb) ** 2; } return qa > 0 && qb > 0 ? c / Math.sqrt(qa * qb) : 0; })(histRaw) < 0.3 && next[i] * imbalance(next) > 0 ? -0.03 : 0; const ac1Shrink = (next, i) => ((h) => { const s = h.slice(-72); if (s.length < 72) return 0; let my = 0; for (const v of s) my += v; my /= 72; let c = 0, q = 0; for (const v of s) q += (v - my) ** 2; for (let t = 1; t < 72; t++) c += (s[t] - my) * (s[t - 1] - my); return q > 0 ? c / q : 0; })(histRaw[i]) > 0.2 && next[i] * imbalance(next) > 0 ? -0.02 : 0; const bstShrink = (next, i) => ((H) => { const s = H[i].slice(-72); if (s.length < 72) return 0; const bk = new Array(72).fill(0); for (const h of H) { const o = h.slice(-72); if (o.length < 72) return 0; for (let t = 0; t < 72; t++) bk[t] += o[t] / H.length; } const bt = (lo, hi) => { let ma = 0, mbb = 0; for (let t = lo; t < hi; t++) { ma += s[t]; mbb += bk[t]; } ma /= (hi - lo); mbb /= (hi - lo); let c = 0, q = 0; for (let t = lo; t < hi; t++) { c += (s[t] - ma) * (bk[t] - mbb); q += (bk[t] - mbb) ** 2; } return q > 0 ? c / q : 1; }; return Math.abs(bt(36, 72) - bt(0, 36)); })(histRaw) > 1.1 && next[i] * imbalance(next) > 0 ? -0.0075 : 0; const tcsShrink = (next, i) => Math.abs(next[i] - held[i]) > 0.3 && next[i] * imbalance(next) > 0 ? -0.03 : 0; const resShrink = (next, i) => ((H) => { const s = H[i].slice(-72); if (s.length < 72) return 0; const bk = new Array(72).fill(0); for (const h of H) { const o = h.slice(-72); if (o.length < 72) return 0; for (let t = 0; t < 72; t++) bk[t] += o[t] / H.length; } let my = 0, mb = 0; for (let t = 0; t < 72; t++) { my += s[t]; mb += bk[t]; } my /= 72; mb /= 72; let c = 0, q = 0; for (let t = 0; t < 72; t++) { c += (s[t] - my) * (bk[t] - mb); q += (bk[t] - mb) ** 2; } const beta = q > 0 ? c / q : 1; const al = my - beta * mb; let mom = 0, qr = 0; for (let t = 0; t < 72; t++) { const r = s[t] - al - beta * bk[t]; qr += r * r; if (t >= 36) mom += r; } const sd = Math.sqrt(qr / 72); return sd > 0 ? mom / (sd * Math.sqrt(36)) : 0; })(histRaw) < -0.8 && next[i] < 0 && next[i] * imbalance(next) > 0 ? -0.01 : 0;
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
  // Relief for dominant-side legs pointing away from the reference.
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
  // Extra shrink when few legs share the reference sign.
  const bookDisagreeShrink = (next, book) => next.filter((v, j) => v
    * (book[SYMBOLS[j]] || 0) > 0).length <= 3 ? 0.06 : 0;
  // Extra shrink on legs drifted from the reference book.
  const heldBookDriftShrink = (book, i) => held.filter((v, j) => Math.abs(v
    - (book[SYMBOLS[j]] || 0)) > 0.1).length >= 4
    && Math.abs(held[i] - (book[SYMBOLS[i]] || 0)) > 0.1 ? 0.04 : 0;
  // Extra shrink when the target book contracts gross against held.
  const grossContractShrink = (next) => grossOf(held) - grossOf(next)
    > 0.09 ? 0.055 : 0;
  // Extra shrink when EMA disagreements carry much gross.
  const emaSignWeightedShrink = (dis, next) => dis.emaSgn.reduce(
    (a, b, j) => a + b * Math.abs(next[j]), 0) > 0.25 ? 0.045 : 0;
  // Extra shrink when disagreements carry much gross.
  const signWeightedShrink = (dis, next) => dis.sgn.reduce((a, b, j) => a
    + b * Math.abs(next[j]), 0) > 0.2 ? 0.05 : 0;
  // Extra shrink when long legs carry most of target gross.
  const longShareShrink = (next) => next.reduce((a, b) => a
    + Math.max(0, b), 0) > 0.72 * grossOf(next) ? 0.03 : 0;
  // Extra shrink on a leg disputed by challenger and book.
  const dominantBookDisagreeShrink = (dis, next, book, i) => (next[i]
    * imbalance(next) > 0 && next[i] * (book[SYMBOLS[i]] || 0) <= 0
    ? 0.035 * dis.sgn[i] : 0)
    + (next[i] * (book[SYMBOLS[i]] || 0) < 0
      && Math.abs(book[SYMBOLS[i]] || 0) > 0.08
      ? 0.64 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9)
        * dis.sgn[i] : 0);
  // Extra shrink growing with distance from the reference book.
  const bookDistanceShrink = (next, book, i) => (grossOf(next) >= 0.5
    ? 0.14 : 0.11)
    * Math.max(0, Math.abs(next[i] - (book[SYMBOLS[i]] || 0)) - 0.105);
  // Extra shrink on a brand-new middling leg at low gross.
  const newLegShrink = (next, i) => Math.abs(held[i]) <= 0.005
    && Math.abs(next[i]) > 0.05 && Math.abs(next[i]) <= 0.0875
    && grossOf(next) < 0.45 && next[i] * imbalance(next) > 0
    ? 0.055 + 2.0 * (0.45 - grossOf(next)) ** 2 : 0;
  // Extra shrink on a leg flipping against a held leg.
  const flipDominantShrink = (next, i) => next[i] * held[i] < 0
    && Math.abs(held[i]) > 0.05 && next[i] * imbalance(next) > 0
    ? 0.04 : 0;
  // Extra shrink on the largest leg against the lean.
  const topLegDisagreeShrink = (dis, next, i) => (Math.abs(next[i])
    >= Math.max(...Array.from(next, (v) => Math.abs(v)))
    && next[i] * imbalance(next) < 0 ? 0.05 * dis.sgn[i] : 0)
    + (Math.abs(next[i]) >= Math.max(...Array.from(next, (v) => Math.abs(v)))
      && dis.emaSgn[i] === 1 ? 0.48 * Math.abs(next[i] - held[i])
        / Math.max(next.reduce((a, b, j) => a + Math.abs(b - held[j]), 0), 1e-9)
        * dis.sgn[i] : 0);
  const smallFlipShrink = (next, i) => (next[i] * held[i] < 0
    && Math.abs(held[i]) > 0.02 && Math.abs(held[i]) <= 0.05
    && next[i] * imbalance(next) !== 0 ? 0.03 : 0)
    + (next[i] * held[i] < 0 && Math.abs(held[i]) > 0.02 && Math.abs(held[i]) <= 0.06 && next[i] * imbalance(next) < 0 ? 0.03 : 0);
  // Extra shrink on the second-largest disputed leg.
  const secondLegDisagreeShrink = (dis, next, i) => {
    const sizes = Array.from(next, (v) => Math.abs(v)).sort((a, b) => b - a);
    return Math.abs(next[i]) >= sizes[1] && Math.abs(next[i]) < sizes[0]
      ? dis.sgn[i] * (0.03 * (1 + dis.emaSgn[i]) + dis.emaSgn[i] * (0.24 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) + 0.32 * Math.abs(next[i]) / Math.max(sizes[0] + sizes[1], 1e-9) + 0.24 * Math.abs(next[i]) / Math.max(sizes[0], 1e-9) + (sizes[1] > 0.8 * sizes[0] ? 0.24 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) : 0))) : 0;
  };
  // Third-largest leg disputed by challenger and EMA.
  const thirdLegDisagreeShrink = (dis, next, i) => {
    const sizes = Array.from(next, (v) => Math.abs(v)).sort((a, b) => b - a);
    return Math.abs(next[i]) >= sizes[2] && Math.abs(next[i]) < sizes[1] && dis.emaSgn[i] === 1 ? (0.64 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) + 0.96 * Math.abs(next[i] - held[i]) / Math.max(next.reduce((a, b, j) => a + Math.abs(b - held[j]), 0), 1e-9)) * dis.sgn[i] : 0;
  };
  // Forecast drift of each leg against the others, in cross-leg sd.
  let muCache = { drift: null, out: null };
  const muRel = () => { if (muCache.drift === lastDrift) return muCache.out;
    const d = lastDrift || new Float64Array(M); let m = 0, v = 0;
    for (let j = 0; j < M; j++) m += d[j] / M;
    for (let j = 0; j < M; j++) v += (d[j] - m) ** 2 / M;
    const sd = Math.sqrt(v) || 1, out = Array.from(d, (x) => (x - m) / sd);
    muCache = { drift: lastDrift, out }; return out; };
  // Extra shrink on disputed legs: high-beta, lean crowd, trend, drift, trailing.
  const disagreementCountShrink = (dis, next, i) => (dis.sgn.reduce((a, b) => a + b, 0) >= 5 && next[i] * imbalance(next) > 0 ? 0.03 : 0)
    + (vol.beta[i] > 1.3 ? 1.28 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i]
      * (1 + Math.abs(next[i]) / Math.max(...Array.from(next, (v) => Math.abs(v)), 1e-9)) : 0)
    + (vol.liftNow > 1.2 ? 2.56 * Math.abs(next[i])
      / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0)
    + (muRel()[i] * next[i] < 0 && Math.abs(muRel()[i]) > 1
      ? 0.48 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0)
    + (i === SOL && Math.abs(muRel()[JITOSOL] - muRel()[SOL]) > 1.5
      ? 0.96 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0)
    + (i === SOL && Math.abs(next[SOL]) < 0.85 * Math.abs(next[JITOSOL])
      ? (Math.abs(next[SOL]) < 0.5 * Math.abs(next[JITOSOL]) ? 5.6 : 5.12)
        * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0)
    + ((i === 4 && Math.abs(next[4]) < 0.4 * Math.max(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6])))
      || (i === 7 && Math.abs(next[7]) < 0.35 * Math.max(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6])))
      ? 5.12 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0);
  // Small disputed legs far under the fee legs they trail; POPCAT smooth; small legs pay more after 13:00.
  const smallLegShrink = (dis, next, i, hourOfDay) => ((i === 3 && Math.abs(next[3]) < 0.65 * Math.min(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6]))) || (i === 7 && Math.abs(next[7]) < 0.3 * Math.max(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6]))) || (i === 1 && Math.abs(next[1]) < 0.35 * ((Math.abs(next[0]) + Math.abs(next[2]) + Math.abs(next[6])) - Math.max(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6])) - Math.min(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6])))) || (i === 4 && Math.abs(next[4]) < 0.6 * Math.abs(next[0])) ? 5.12 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0) + (i === 3 ? 5.12 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] * Math.max(0, 1 - Math.abs(next[3]) / Math.max(0.65 * Math.min(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6])), 1e-9)) : 0) + (Math.abs(next[i]) < 0.4 * Math.max(Math.abs(next[0]), Math.abs(next[2]), Math.abs(next[6])) && hourOfDay >= 13 ? 5.12 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0);
  // Disputed legs far from the execution book pay more.
  const execGapShrink = (dis, next, i) => Math.abs(next[i] - dis.execVec[i]) > 0.1 ? 1.92 * Math.abs(next[i]) / Math.max(grossOf(next), 1e-9) * dis.sgn[i] : 0;
  const deadbandWidth = (i, next) => {
    if (i === 0 || i === 2 || i === 6) return 2.5;
    const diff = imbalance(next);
    return Math.abs(diff) > 0.27 && next[i] * diff > 0 ? 2.0 : 2.5;
  };

  function target(costs, reference) {
    vol.fit();
    const fc = forecast(vol); lastDrift = fc.drift;
    const view = outlook(vol, fc, stressed), implied = impliedReturns(reference, view);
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
        if (next.every(Number.isFinite)) { const nh = new Float64Array(M); const useBand = hourOfDay >= 13 ? grossOf(next) > 0.5 : grossOf(SYMBOLS.map((s) => book[s] || 0)) > 0.555; for (let i = 0; i < M; i++) { const cap = capOf(hourOfDay, i, stressed, next, book); const lim = (i === 0 || i === 2 || i === 6) ? 1 : Math.min(Math.max(0.15, Math.min(cap, cap - 0.17 * Math.max(0, advOf(i, 109, next[i]) - 0.5))), Math.max(0.16, Math.min(cap, cap - 0.18 * Math.max(0, jsOf(i, 90) - 0.1)))); let x = Math.max(-lim, Math.min(lim, next[i])); if (!(i === 0 || i === 2 || i === 6)) x *= (1 - Math.min(0.55, ((0.70 * Math.max(0, dis.rel[i] - 0.2)) + (phBetaE(i)) + 1.0 * (0.70 * Math.max(0, dis.rel[i] - 0.2)) * (phBetaE(i))) + (0.48 * Math.max(0, dis.abs[i] - 0.05)) * (1 + 2.0 * Math.max(0, dis.hzRel[i] - 0.2)) + 0.12 * (next[i] * held[i] < 0 ? 1 : 0) + 0.08 * (Math.abs(next[i]) < 0.55 * Math.abs(held[i]) ? 1 : 0) + 0.035 * inBand(next[i], 0.55 * held[i], held[i] - 0.025) + 0.04 * inBand(next[i], 0.25 * held[i], 0.55 * held[i]) + dayShrink(hourOfDay) + imbalanceShrink(next) + bookCosineShrink(next, book) + signCountShrink(next) + growCountShrink(next) + bookDisagreeShrink(next, book) + heldBookDriftShrink(book, i) + signWeightedShrink(dis, next) + grossContractShrink(next) + emaSignWeightedShrink(dis, next) + longShareShrink(next) + dominantBookDisagreeShrink(dis, next, book, i) + bookDistanceShrink(next, book, i) + newLegShrink(next, i) + flipDominantShrink(next, i) + smallFlipShrink(next, i) + topLegDisagreeShrink(dis, next, i) + secondLegDisagreeShrink(dis, next, i) + thirdLegDisagreeShrink(dis, next, i) + disagreementCountShrink(dis, next, i) + smallLegShrink(dis, next, i, hourOfDay) + execGapShrink(dis, next, i) + dominantSideRelief(next, book, i) + switchShrink(i, hourOfDay, dis, next) + volVolShrink(next, i) + betaLoShrink(next, i) + dsrShrink(next, i) + tovShrink(next, i) + rcmShrink(next, i) + corrstabShrink(next, i) + dsr2Shrink(next, i) + ac1Shrink(next, i) + tailShrink(next, i) + bstShrink(next, i) + tcsShrink(next, i) + resShrink(next, i) + dispersionShrink(next, i) + semivarRelief(next, i) + medianGapShrink(next, i) + rzJumpRelief(next, i) + ((Math.abs(((h) => { const s = h.slice(-72); if (s.length < 72) return 0; let mx = 35.5, my = 0; for (const v of s) my += v; my /= 72; let c = 0, q = 0; for (let t = 0; t < 72; t++) { c += (t - mx) * (s[t] - my); q += (s[t] - my) ** 2; } const sd = Math.sqrt(q / 72); return sd > 0 ? (c / 1559) * 72 / sd : 0; })(histRaw[i])) < 0.15 && next[i] * imbalance(next) > 0) ? -0.015 : 0) + relRankShrink(dis, i) + otherSameRelief(next, i) + streakRelief(next, i))); const dl = x - held[i]; if (useBand && Math.abs(dl) < deadbandWidth(i, next) * costs[i]) x = held[i]; nh[i] = x; } held = nh; }
      }
      return held;
    },
  };
}
