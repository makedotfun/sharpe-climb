// Slow currents of single symbols, read from the depth of their pools and from their own returns.
//
// Every symbol's own return carries a drift that comes and goes over a day or two. The depth of its pool moves with that
// drift: the log depth around its own middle is, in units of its spread, `rho` times the current plus something unrelated,
// both forgetting at the same pace. Given the depth, what is left of the current is a hidden state of its own, and the
// returns show it hour by hour. How strong the currents are and how much the depth tells differ from path to path: a grid
// of both is weighed by how well each point has foretold the returns of all symbols so far.
import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt } = Math;
const M = SYMBOLS.length;
const KEEP = exp(-1 / 36); // of a current over one hour
const BETA = [0.54, 1.49, 0.85, 1.14, 1.2, 0.86, 0.69, 1.23];
const USUAL = [0.24, 0.42, 0.16, 0.42, 0.47, 0.15, 0.18, 0.35].map((x) => (x * x) / 8760); // own variance of an hour
const MARKET = (0.7 * 0.7) / 8760;
const USUAL_HOURS = 24;
const VARIANCE_KEEP = exp(-1 / 120);
const SPREAD = 0.14; // of the log depth around its middle
const SPREAD_HOURS = 40;
const SWITCH = 0.1; // a jump of all pools at once is the market's, not a symbol's
const STRENGTHS = [0.03, 0.12, 0.19, 0.26, 0.33, 0.4];
const SHARES = [0, 0.2, 0.4, 0.6, 0.8];
const CAP = 4;

function median(x) {
  const s = [...x].sort((a, b) => a - b);
  return 0.5 * (s[M / 2 - 1] + s[M / 2]);
}

/** Reads the currents of all symbols hour by hour. */
export function createFlow() {
  const v = Float64Array.from(USUAL), dev = new Float64Array(M);
  const sum = new Float64Array(M), first = new Float64Array(M), depth = new Float64Array(M);
  const grid = STRENGTHS.flatMap((a) => SHARES.map((rho) => ({ a, rho, fit: 0, x: new Float64Array(M), p: 1 - rho * rho })));
  const drift = new Float64Array(M), own = new Float64Array(M);
  let last = null, before = null, n = 0, shift = 0, market = MARKET;
  let spread2 = SPREAD * SPREAD * SPREAD_HOURS, seen = SPREAD_HOURS, weight = USUAL_HOURS;

  // own returns in units of their own spread; the market move is taken out
  function shocks(r) {
    let num = 0, den = 1 / market;
    for (let i = 0; i < M; i++) { num += (BETA[i] / v[i]) * r[i]; den += (BETA[i] / v[i]) * BETA[i]; }
    const f = num / den;
    market = VARIANCE_KEEP * market + (1 - VARIANCE_KEEP) * min(f * f + 1 / den, 12 * market);
    const gain = max(1 - VARIANCE_KEEP, 1 / ++weight);
    return r.map((x, i) => {
      const e = x - BETA[i] * f, z = e / sqrt(v[i]);
      v[i] += gain * (min(e * e + BETA[i] * BETA[i] / den, 10 * v[i]) - v[i]);
      return max(-CAP, min(CAP, z));
    });
  }

  // log depth around its middle, in units of its spread
  function readDepth(now) {
    n++;
    if (n === 1) first.set(now);
    else {
      for (let i = 0; i < M; i++) {
        if (n > 2) sum[i] += depth[i];
        const step = now[i] - depth[i];
        spread2 += min(step * step, 0.02) / (1 - KEEP * KEEP) / M;
      }
      seen++;
    }
    depth.set(now);
    const scale = sqrt(spread2 / seen), a = 1 - KEEP, all = 2 + max(0, n - 2) * a;
    for (let i = 0; i < M; i++) dev[i] = n < 2 ? 0 : max(-3.5, min(3.5, (now[i] - (first[i] + now[i] + a * sum[i]) / all) / scale));
  }

  function learn(z) {
    let top = -Infinity;
    for (const g of grid) {
      const { a, rho, x } = g, s = 1 + a * a * g.p, k = (a * g.p) / s;
      let miss = 0;
      for (let i = 0; i < M; i++) {
        const e = z[i] - a * (rho * dev[i] + x[i]);
        miss += (e * e) / s + log(s);
        x[i] = KEEP * (x[i] + k * e);
      }
      g.p = KEEP * KEEP * (1 - a * k) * g.p + (1 - KEEP * KEEP) * (1 - rho * rho);
      g.fit -= 0.4 * miss;
      top = max(top, g.fit);
    }
    return top;
  }

  /** Takes one closed hour: log closes and log depths (at the open and at the close). */
  function observe(close, opened, closed) {
    let top = 0;
    if (last) {
      const gap = median(opened.map((x, i) => x - before[i]));
      if (abs(gap) > SWITCH) shift += gap;
      top = learn(shocks(close.map((x, i) => x - last[i])));
    }
    last = close;
    before = closed;
    readDepth(closed.map((x) => x - shift));
    drift.fill(0);
    let all = 0;
    for (const g of grid) {
      const w = exp(g.fit - top);
      all += w;
      for (let i = 0; i < M; i++) drift[i] += w * g.a * (g.rho * dev[i] + g.x[i]);
    }
    for (let i = 0; i < M; i++) { drift[i] *= sqrt(v[i]) / all; own[i] = v[i]; }
  }

  // drift: expected own log return of the next hour; own: variance of an hour's own return
  return { observe, drift, own, beta: BETA, marketVariance: () => market };
}
