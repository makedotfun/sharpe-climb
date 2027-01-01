import { readTrendLevel } from './trend-level.js';
import { SYMBOLS } from './universe.js';

const { cos, exp, log, max, min, sin, sqrt, PI } = Math;
const M = SYMBOLS.length;
const HOURS = 2048;
const MARKET = { shock: 0.105, keep: 0.855, square: 1 };
const OWN = { shock: 0.07, keep: 0.877, square: 1.27 };
const M_CONST = 1 - MARKET.shock * MARKET.square - MARKET.keep;
const O_CONST = 1 - OWN.shock * OWN.square - OWN.keep;
const SHOCK_CAP = 14;
const BETA_START = [0.5, 1.36, 0.9, 1.24, 1.19, 0.9, 0.7, 1.21];
const BETA_HOURS = 40;
const BETA_ERROR = 0.08;
const OWN_USUAL = [24, 49, 20, 46, 50, 20, 22, 43];
const OWN_USUAL2 = Float64Array.from(OWN_USUAL, (x) => x * x);
const WITNESS = Float64Array.from([1, 1, 0.75, 1, 1, 0.75, 1, 1]);
const OWN_SPREAD = 0.45;
const STRESS_START = 1.65;
const STRESS_HOURS = 24;
const PROFILE_START = { c: -0.12, s: -0.09 };
const PROFILE_HOURS = 60;
const BURN = 12;
const COS = Float64Array.from({ length: 24 }, (_, h) => cos((PI * h) / 12));
const SIN = Float64Array.from({ length: 24 }, (_, h) => sin((PI * h) / 12));
const FIRST_ROUNDS = 10;
const ROUNDS = 1;
const RANGE_MEAN = 0.5566;
const FIRST_STEP = 11 / 144;

export function barVariance(o, h, l, c, before) {
  const range = (h - c) * (h - o) + (l - c) * (l - o);
  const open = o - before - (c - before) / 12;
  return max(1e-9, ((4 * range) / RANGE_MEAN + (open * open) / FIRST_STEP) / 5);
}

function start(s) {
  const total = s._p;
  let spread = 0, betas = 0;
  for (let i = 0; i < M; i++) {
    let sum = 0, n = 0;
    for (let t = 0; t < s.n; t++) if (s.ok[t]) { sum += log(s.v[t * M + i]); n++; }
    total[i] = 1.25 * exp(sum / max(1, n));
    spread += sqrt(total[i]);
    betas += s.beta[i];
  }
  const mkt = (0.62 * spread) / betas;
  s.market = mkt * mkt;
  for (let i = 0; i < M; i++) s.own[i] = max(0.3 * total[i], total[i] - s.beta[i] * s.beta[i] * s.market);
  s.ready = true;
}

function filter(s, from = 0) {
  const { n, r, hod, stress, lift, beta, own, market, mv, iv, shape, hi, z, ok, _b2, _wb } = s;
  if (from === 0) {
    for (let h = 0; h < 24; h++) shape[h] = exp(2 * (s.profile.c * COS[h] + s.profile.s * SIN[h]));
    s.hm = 1;
    hi.fill(1);
    z.fill(0);
    s.zm = 0;
    s.hours = 0;
  }
  for (let i = 0; i < M; i++) {
    _b2[i] = beta[i] * beta[i];
    _wb[i] = WITNESS[i] * beta[i];
  }
  const stressed2 = s.stressed * s.stressed;
  let hm = s.hm, zm = s.zm, hours = s.hours;
  for (let t = from; t < n; t++) {
    const level = shape[hod[t]] * (stress[t] ? stressed2 : lift[t]), row = t * M, m = market * hm * level;
    const use = t >= BURN && ok[t] ? 1 : 0;
    let num = 0, den = 1 / m;
    for (let i = 0; i < M; i++) {
      const ivi = own[i] * hi[i] * level;
      iv[row + i] = ivi;
      const w = _wb[i] / ivi;
      num += w * r[row + i];
      den += w * beta[i];
    }
    mv[t] = m;
    const invDen = 1 / den, f = num * invDen, shock = min(SHOCK_CAP, (f * f + invDen) / m);
    zm += use * shock;
    hours += use;
    hm = M_CONST + hm * (MARKET.keep + MARKET.shock * shock);
    for (let i = 0; i < M; i++) {
      const e = r[row + i] - beta[i] * f;
      const z2 = min(SHOCK_CAP, (e * e + _b2[i] * invDen) / iv[row + i]);
      z[i] += use * z2;
      hi[i] = O_CONST + hi[i] * (OWN.keep + OWN.shock * z2);
    }
  }
  s.hm = hm;
  s.zm = zm;
  s.hours = hours;
  s.passed = n;
}

function readRanges(s) {
  const { n, r, v, stress, beta, own, mv, iv, hod, ok, profile, width, _p: p, _q: q, _b: b, _b2, _invOwn } = s;
  p.fill(0); q.fill(0); b.fill(0);
  for (let i = 0; i < M; i++) {
    _b2[i] = beta[i] * beta[i];
    _invOwn[i] = 1 / own[i];
  }
  let sum0 = 0, sum1 = 0, cnt0 = 0, cnt1 = 0;
  let cc = PROFILE_HOURS, ss = PROFILE_HOURS;
  let cy = PROFILE_HOURS * (PROFILE_START.c - profile.c), sy = PROFILE_HOURS * (PROFILE_START.s - profile.s);
  width.fill(-1, 0, n);
  for (let t = BURN; t < n; t++) {
    if (!ok[t]) continue;
    const row = t * M, mvt = mv[t];
    let x = 0, wt = 0;
    for (let i = 0; i < M; i++) {
      const m = _b2[i] * mvt, e = iv[row + i], all = m + e, invAll = 1 / all, w = invAll * invAll, u = e * _invOwn[i];
      const ri = r[row + i], z2 = ri * ri * invAll, seen = v[row + i] / (1 - (0.132 * z2) / (1 + 0.16 * z2)), y = min(seen, 12 * all);
      x += y * invAll;
      wt += min(5, seen * invAll);
      p[i] += w * y * u;
      q[i] += w * m * u;
      b[i] += w * u * u;
    }
    x /= M;
    width[t] = wt / M;
    const off = 0.5 * (min(x, 4) - 1), h = hod[t], c = COS[h], g = SIN[h];
    if (stress[t]) { sum1 += x; cnt1++; } else { sum0 += x; cnt0++; }
    cc += c * c;
    ss += g * g;
    cy += c * off;
    sy += g * off;
  }
  for (let i = 0; i < M; i++) { p[i] /= b[i]; q[i] /= b[i]; }
  if (cnt0 > 0 && cnt1 > 0) {
    const ratio = (sum1 / cnt1) / (sum0 / cnt0), seen = cnt1 / (cnt1 + STRESS_HOURS);
    s.stressed = max(1.1, min(3.5, exp(seen * log(s.stressed * sqrt(ratio)) + (1 - seen) * log(STRESS_START))));
  }
  profile.c += (0.7 * cy) / cc;
  profile.s += (0.7 * sy) / ss;
}

function fitLevels(s) {
  readRanges(s);
  const { own, z, hours, beta, _p: p, _q: q, _res: residual } = s;
  const noise = 4 / max(24, hours);
  let top = s.zm / hours / MARKET.square / (1.5 * noise), bottom = 1 / (1.5 * noise), scale = 0;
  for (let i = 0; i < M; i++) {
    const ri = (own[i] * z[i]) / hours / OWN.square;
    residual[i] = ri;
    const qe = (BETA_ERROR / beta[i]) * q[i];
    const a = q[i] / (noise * ri * ri + qe * qe);
    top += a * (p[i] - ri);
    bottom += a * q[i];
    scale += log(own[i] / OWN_USUAL2[i]) / M;
  }
  const multiple = max(0.5, min(2, top / bottom)), expScale = exp(scale), invBottom = 1 / bottom;
  for (let i = 0; i < M; i++) {
    const usual = expScale * OWN_USUAL2[i], us = OWN_SPREAD * usual, u = 1 / (us * us);
    const ri = residual[i], a = 1 / (noise * ri * ri), be = BETA_ERROR / beta[i];
    const c = 1 / (q[i] * q[i] * (invBottom + be * be) + 1e-4 * p[i] * p[i]);
    own[i] = max(0.2 * usual, (u * usual + a * ri + c * (p[i] - multiple * q[i])) / (u + a + c));
  }
  s.market *= multiple ** 0.8;
}

function fitBetas(s) {
  const { n, r, beta, mv, iv, ok, _p: num, _q: den, _b: w, _b2, _wb } = s;
  num.fill(0); den.fill(0);
  for (let i = 0; i < M; i++) {
    _b2[i] = beta[i] * beta[i];
    _wb[i] = WITNESS[i] * beta[i];
  }
  for (let t = BURN; t < n; t++) {
    if (!ok[t]) continue;
    const row = t * M, mvt = mv[t];
    let a = 0, b = 1 / mvt;
    for (let i = 0; i < M; i++) {
      const ri = r[row + i], ivi = iv[row + i], tot = _b2[i] * mvt + ivi;
      const z2 = (ri * ri) / tot;
      const wi = (_wb[i] / ivi) * (z2 > 16 ? 16 / z2 : 1);
      w[i] = wi;
      a += wi * ri;
      b += wi * beta[i];
    }
    const ab = a / b;
    if (ab * ab > 12 * mvt) continue;
    for (let i = 0; i < M; i++) {
      const ri = r[row + i], ivi = iv[row + i], bi = b - w[i] * beta[i], fi = (a - w[i] * ri) / bi;
      const limit = 4 * sqrt(_b2[i] * mvt + ivi), g = 1 / (ivi + _b2[i] / bi);
      num[i] += g * fi * max(-limit, min(limit, ri));
      den[i] += g * fi * fi;
    }
  }
  let mean = 0;
  const invHrs = BETA_HOURS / max(1, s.hours);
  for (let i = 0; i < M; i++) {
    const prior = den[i] * invHrs;
    beta[i] = max(0.1, 0.4 * beta[i] + (0.6 * (num[i] + prior * BETA_START[i])) / (den[i] + prior));
    mean += beta[i] / M;
  }
  s.market *= mean * mean;
  for (let i = 0; i < M; i++) beta[i] /= mean;
}

export function createVolatility() {
  const s = {
    n: 0, hours: 0, passed: 0, zm: 0, hm: 1, market: 0, stressed: STRESS_START, profile: { ...PROFILE_START }, ready: false, edge: 0,
    r: new Float64Array(HOURS * M), v: new Float64Array(HOURS * M), iv: new Float64Array(HOURS * M), mv: new Float64Array(HOURS),
    hod: new Uint8Array(HOURS), ok: new Uint8Array(HOURS), stress: new Uint8Array(HOURS), shape: new Float64Array(24),
    beta: Float64Array.from(BETA_START), own: new Float64Array(M), hi: new Float64Array(M), z: new Float64Array(M),
    width: new Float64Array(HOURS), lift: new Float64Array(HOURS).fill(1), odds: new Float64Array(HOURS), liftNow: 1,
    _p: new Float64Array(M), _q: new Float64Array(M), _b: new Float64Array(M), _res: new Float64Array(M),
    _b2: new Float64Array(M), _wb: new Float64Array(M), _invOwn: new Float64Array(M),
  };
  s.push = (hod, r, v, ok, edge) => {
    if (s.n === HOURS) return;
    const t = s.n++;
    s.hod[t] = hod;
    s.ok[t] = ok ? 1 : 0;
    s.r.set(r, t * M);
    s.v.set(v, t * M);
    if (edge && !s.edge) s.stress.fill(edge > 0 ? 1 : 0, 0, t);
    if (edge) s.edge = edge;
    s.stress[t] = s.edge < 0 ? 1 : 0;
  };
  s.fit = () => {
    const rounds = s.ready ? ROUNDS : FIRST_ROUNDS;
    if (!s.ready) start(s);
    for (let k = 0; k < rounds; k++) { filter(s); fitLevels(s); fitBetas(s); readTrendLevel(s); }
    filter(s);
  };
  s.follow = () => {
    for (let t = s.passed; t < s.n; t++) s.lift[t] = s.stress[t] ? 1 : s.liftNow;
    filter(s, s.passed);
  };
  return s;
}
