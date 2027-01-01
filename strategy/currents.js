import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt, LN2 } = Math;
const M = SYMBOLS.length;
const KEEP = exp(-1 / 40);
const FRESH = 1 - KEEP * KEEP;
const STRENGTHS = [0.12, 0.2, 0.3];
const TIES = [0.35, 0.65];
const TEMPER = 0.5;
const BETA = [0.54, 1.49, 0.85, 1.14, 1.2, 0.86, 0.69, 1.23];
const USUAL = [0.24, 0.42, 0.16, 0.42, 0.47, 0.15, 0.18, 0.35].map((x) => (x * x) / 8760);
const MARKET = (0.7 * 0.7) / 8760;
const LONG = 168;
const START = 24;
const QUICK = 1 - exp(-1 / 10);
const PRESENT = 0.7;
const RANGE = 0.4;
const CLIP = 2;
const WILD = 12;
const BETA_PRIOR = 0.3;
const SPREAD = 0.14;
const SPREAD_HOURS = 40;
const JUMP = 0.1;
const BODY_K = 2 * LN2 - 1;
const FADE = Float64Array.of(KEEP * KEEP, KEEP * KEEP, KEEP, KEEP * KEEP, KEEP * KEEP, KEEP, KEEP, KEEP, 1);
const seen = { miss: 0, size: 0 };
const sortBuf = new Float64Array(M);

function medianBuf(x) {
  for (let i = 0; i < M; i++) {
    const v = x[i];
    let j = i - 1;
    while (j >= 0 && sortBuf[j] > v) { sortBuf[j + 1] = sortBuf[j]; j--; }
    sortBuf[j + 1] = v;
  }
  return 0.5 * (sortBuf[3] + sortBuf[4]);
}

function createState() {
  return { mean: Float64Array.of(0, 0, 0), cov: Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 4) };
}

function readAlone({ mean, cov }, a, value, noise) {
  const r0 = cov[0] * a, r1 = cov[3] * a, r2 = cov[6] * a;
  const size = r0 * a + noise, root = sqrt(size);
  const miss = value - mean[0] * a;
  const step = miss / root / root;
  const p0 = r0 / size, p1 = r1 / size, p2 = r2 / size;
  mean[0] += r0 * step; mean[1] += r1 * step; mean[2] += r2 * step;
  cov[0] -= p0 * r0; cov[1] -= p0 * r1; cov[2] -= p0 * r2;
  cov[3] -= p1 * r0; cov[4] -= p1 * r1; cov[5] -= p1 * r2;
  cov[6] -= p2 * r0; cov[7] -= p2 * r1; cov[8] -= p2 * r2;
  seen.miss = (miss * miss) / size;
  seen.size = size;
}

function readLook({ mean, cov }, l0, l1, value) {
  const r0 = cov[0] * l0 + cov[1] * l1 + cov[2];
  const r1 = cov[3] * l0 + cov[4] * l1 + cov[5];
  const r2 = cov[6] * l0 + cov[7] * l1 + cov[8];
  const size = r0 * l0 + r1 * l1 + r2 + 1e-6, root = sqrt(size);
  const miss = value - (mean[0] * l0 + mean[1] * l1 + mean[2]);
  const z = miss / root;
  const step = (z < -6 ? -6 : z > 6 ? 6 : z) / root;
  const p0 = r0 / size, p1 = r1 / size, p2 = r2 / size;
  mean[0] += r0 * step; mean[1] += r1 * step; mean[2] += r2 * step;
  cov[0] -= p0 * r0; cov[1] -= p0 * r1; cov[2] -= p0 * r2;
  cov[3] -= p1 * r0; cov[4] -= p1 * r1; cov[5] -= p1 * r2;
  cov[6] -= p2 * r0; cov[7] -= p2 * r1; cov[8] -= p2 * r2;
  seen.miss = (miss * miss) / size;
  seen.size = size;
}

function forget({ mean, cov }) {
  mean[0] *= KEEP;
  mean[1] *= KEEP;
  cov[0] = cov[0] * FADE[0] + FRESH;
  cov[1] *= FADE[1];
  cov[2] *= FADE[2];
  cov[3] *= FADE[3];
  cov[4] = cov[4] * FADE[4] + FRESH;
  cov[5] *= FADE[5];
  cov[6] *= FADE[6];
  cov[7] *= FADE[7];
  cov[8] = cov[8] * FADE[8] + 1e-7;
}

function createShocks() {
  const own = Float64Array.from(USUAL), beta = Float64Array.from(BETA);
  const cross = Float64Array.from(beta, (b) => b * MARKET);
  const quick = new Float64Array(M).fill(1);
  const usual = Float64Array.from(beta, (b, i) => own[i] + b * b * MARKET);
  const noise = new Float64Array(M), z = new Float64Array(M);
  const level = { own, beta, market: MARKET };
  const out = { z, noise };
  let hours = START;

  function take(r, ranges) {
    const rate = max(1 / LONG, 1 / ++hours);
    let top = 0, all = 0;
    for (let i = 0; i < M; i++) {
      const rx = ranges[i], now = min(rx / usual[i], WILD);
      usual[i] += rate * (min(rx, WILD * usual[i]) - usual[i]);
      const ni = (1 - RANGE) * (1 - PRESENT + PRESENT * quick[i]) + RANGE * now;
      noise[i] = ni;
      const w = beta[i] / (own[i] * ni);
      top += w * r[i];
      all += w * beta[i];
    }
    const move = top / all;
    level.market += rate * (move * move - level.market);
    for (let i = 0; i < M; i++) {
      const bi = beta[i], rest = r[i] - bi * move, size = rest * rest + (bi * bi) / all, most = CLIP * sqrt(noise[i]);
      z[i] = max(-most, min(most, rest / sqrt(own[i])));
      quick[i] += QUICK * (min(size / own[i], CLIP * CLIP) - quick[i]);
      own[i] += rate * (min(size, CLIP * CLIP * own[i]) - own[i]);
      cross[i] += rate * (r[i] * move - cross[i]);
      beta[i] = (cross[i] / level.market + BETA_PRIOR * BETA[i]) / (1 + BETA_PRIOR);
    }
    return out;
  }
  return { level, take };
}

function createDepths() {
  const first = new Float64Array(M), last = new Float64Array(M), before = new Float64Array(M);
  const now = new Float64Array(M), gapArr = new Float64Array(M), out = new Float64Array(M);
  let hasLast = false, hasBefore = false, shift = 0, moved = SPREAD * SPREAD * SPREAD_HOURS, hours = SPREAD_HOURS;
  return (opened, closed) => {
    let gap = 0;
    if (hasBefore) {
      for (let i = 0; i < M; i++) gapArr[i] = opened[i] - before[i];
      gap = medianBuf(gapArr);
    }
    if (abs(gap) > JUMP) shift += gap;
    before.set(closed);
    hasBefore = true;
    for (let i = 0; i < M; i++) now[i] = closed[i] - shift;
    if (hasLast) {
      for (let i = 0; i < M; i++) {
        const d = now[i] - last[i];
        moved += min(d * d, 0.02) / (2 * (1 - KEEP)) / M;
      }
      hours++;
    } else first.set(now);
    last.set(now);
    hasLast = true;
    const inv = 1 / sqrt(moved / hours);
    for (let i = 0; i < M; i++) out[i] = (now[i] - first[i]) * inv;
    return out;
  };
}

export function createCurrents() {
  const shocks = createShocks(), depths = createDepths(), drift = new Float64Array(M);
  const pairings = STRENGTHS.flatMap((a) => TIES.map((tie) => (
    { a, l0: tie, l1: sqrt(1 - tie * tie), fit: 0, states: Array.from({ length: M }, createState) })));
  const close = new Float64Array(M), last = new Float64Array(M), ret = new Float64Array(M);
  const ranges = new Float64Array(M), opened = new Float64Array(M), closed = new Float64Array(M);
  let hasLast = false;

  function advance(pairing, shock, depth) {
    const { a, l0, l1, states } = pairing;
    let miss = 0;
    for (let i = 0; i < M; i++) {
      const state = states[i];
      if (shock) {
        readAlone(state, a, shock.z[i], shock.noise[i]);
        forget(state);
        miss += seen.miss + log(seen.size);
      }
      readLook(state, l0, l1, depth[i]);
      if (shock) miss += min(seen.miss, 16) + log(seen.size);
    }
    pairing.fit -= 0.5 * TEMPER * miss;
  }

  function observe(bars) {
    for (let i = 0; i < M; i++) {
      const b = bars[i], hl = log(b.h / b.l), co = log(b.c / b.o);
      close[i] = log(b.c);
      ranges[i] = max(1e-9, 0.5 * hl * hl - BODY_K * co * co);
      opened[i] = log(b.o_depth[0]);
      closed[i] = log(b.c_depth[0]);
    }
    let shock = null;
    if (hasLast) {
      for (let i = 0; i < M; i++) ret[i] = close[i] - last[i];
      shock = shocks.take(ret, ranges);
    }
    const depth = depths(opened, closed);
    last.set(close);
    hasLast = true;
    let top = -Infinity;
    for (let p = 0; p < pairings.length; p++) {
      advance(pairings[p], shock, depth);
      if (pairings[p].fit > top) top = pairings[p].fit;
    }
    let all = 0;
    drift.fill(0);
    for (let p = 0; p < pairings.length; p++) {
      const { a, fit, states } = pairings[p], w = exp(fit - top), wa = w * a;
      all += w;
      for (let i = 0; i < M; i++) drift[i] += wa * states[i].mean[0];
    }
    for (let i = 0; i < M; i++) drift[i] *= sqrt(shocks.level.own[i]) / all;
  }

  return { observe, drift, level: shocks.level };
}
