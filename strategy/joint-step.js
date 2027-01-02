import { createCurrents } from './currents.js';
import { createRevision } from './forecast-revision.js';
import { createReconciliation } from './reconcile.js';
import { settle } from './descent.js';
import { createFeatState } from './feat-state.js';
import { SYMBOLS } from './universe.js';

const { abs, exp, max, min, pow, sqrt, trunc } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const TIDE = 0.32;
const OWN = 0.3;
const OWN_NEXT = 0.28;
const CURRENTS = 0.17;
const TRUST = 0.17;
const AVERSION = 190;
const DEPARTURE = 40;
const SHARED = 0.27;
const HOLD = 15.4;
const AWAY = 0.000227;
const PACE = 0.0955;
const PACE_HOURS = 200;
const LEAN = 0.75;

const W_ENS = 0.05;
const W_BASE_V = 0.1;
const V_JENSEN = 1.32;
const W_BASE_F = 0.15;
const F_JENSEN = 0.92;
const FIRST_STEP = 0.15;
const RISK = 148;
const PULL = 122;
const L2_TRADE = 160;
const R_AWAY = 6.5;
const R_BACK = 13;
const P0 = 0.00016;
const P_VOL = -0.85;
const SPAN = 5;
const CAP = 0.48;
const BOOST = 0.025;
const SLOPE = -0.3;
const RES_BASE = 1.1;
const RES_DYN = 4;
const RES_DECAY = 135;

function kink(s, v, m, b, c, p, g) {
  let x = m, y = 0, z = -b;
  if (x > y) { [x, y] = [y, x]; [c, p] = [p, c]; }
  if (g > 0) {
    if (y > z) { [z, y] = [y, z]; [g, p] = [p, g]; }
    if (x > y) { [y, x] = [x, y]; [p, c] = [c, p]; }
  }
  let t = s + c + p + g;
  if (t < v * x) return t / v;
  t -= 2 * c;
  if (t <= v * x) return x;
  if (t < v * y) return t / v;
  t -= 2 * p;
  if (t <= v * y) return y;
  if (g > 0) {
    if (t < v * z) return t / v;
    t -= 2 * g;
    if (t <= v * z) return z;
  }
  return t / v;
}

function runDescent(d, u, h, B, a, v, fee, pr, sF, sC, gPen) {
  let ex = 0;
  for (let i = 0; i < M; i++) ex += B[i] * d[i];
  for (let l = 0; l < 10; l++) {
    let diff = 0;
    for (let q = 0; q < M; q++) {
      const i = l & 1 ? 7 - q : q;
      const x = d[i];
      const off = ex - B[i] * x;
      const pairTerm = i === 2 ? sC * d[5] : i === 5 ? sC * d[2] : 0;
      const y = kink(a[i] - sF * B[i] * off - pairTerm, v[i], u[i], h[i], fee[i], pr[i], gPen);
      ex = off + B[i] * y;
      d[i] = y;
      diff += abs(y - x);
    }
    if (diff < 1e-6) break;
  }
  let gross = 0;
  for (let i = 0; i < M; i++) gross += abs(h[i] + d[i]);
  return gross;
}

function projectGross(d, u, h, B, a, v, fee, pr, sF, sC) {
  let gross = runDescent(d, u, h, B, a, v, fee, pr, sF, sC, 0);
  if (gross <= 1.00001) return gross;
  let lo = 0, hi = 0.00015;
  for (let l = 0; l < 10; l++) {
    gross = runDescent(d, u, h, B, a, v, fee, pr, sF, sC, hi);
    if (gross < 1) break;
    lo = hi;
    hi *= 2;
  }
  for (let l = 0; l < 9; l++) {
    const mid = 0.5 * (lo + hi);
    gross = runDescent(d, u, h, B, a, v, fee, pr, sF, sC, mid);
    if (abs(gross - 1) < 1e-5) break;
    if (gross > 1) lo = mid;
    else hi = mid;
  }
  return gross;
}

export function createJointStep() {
  const revision = createRevision();
  const reconcile = createReconciliation();
  const currents = createCurrents(), feat = createFeatState();
  const Q = new Float64Array(M * M), a = new Float64Array(M), book = new Float64Array(M), w = new Float64Array(M);
  const trade = new Float64Array(M), barsArr = new Array(M);
  const prevW = new Float64Array(M), h = new Float64Array(M), V = new Float64Array(M), D = new Float64Array(M);
  const u = new Float64Array(M), d = new Float64Array(M), fee = new Float64Array(M), pr = new Float64Array(M);
  const ra = new Float64Array(M), rv = new Float64Array(M);
  let held = null, used = PACE_HOURS * PACE, hours = PACE_HOURS, rUsed = 0, rt = 0;

  function weigh(tide, own) {
    for (let i = 0; i < M; i++) {
      const apart = 0.5 * (tide.own[i] + own.own[i]);
      let ai = TIDE * tide.drift[i] + OWN * own.drift[i] + OWN_NEXT * own.nextDrift[i] + CURRENTS * currents.drift[i] + DEPARTURE * apart * book[i];
      const tb = tide.betas[i] * tide.market, ob = own.beta[i] * own.market, row = i * M;
      for (let j = 0; j < M; j++) {
        const market = tb * tide.betas[j] + ob * own.beta[j];
        const risk = AVERSION * (0.5 * SHARED * market + (i === j ? apart : 0));
        Q[row + j] = risk + (i === j ? DEPARTURE * apart : 0);
        ai += TRUST * risk * book[j];
      }
      a[i] = ai;
    }
  }

  function move() {
    let gross = 0, far = 0;
    for (let i = 0; i < M; i++) {
      w[i] = book[i] + LEAN * (held[i] - book[i]);
      gross += abs(w[i]);
    }
    const out = {}, scale = gross > 1 ? 1 / gross : 1;
    for (let i = 0; i < M; i++) {
      const units = trunc(w[i] * scale * GRID);
      far += abs(units / GRID - book[i]);
      if (units !== 0) out[SYMBOLS[i]] = units / GRID;
    }
    used += far;
    hours++;
    return out;
  }

  function refine(pred, answer, tide, own, costs) {
    const Fv = (1 - W_BASE_F) * pred.mktP * F_JENSEN + W_BASE_F * (0.55 * own.market + 0.45 * tide.market);
    const B = pred.beta;
    let exH = 0;
    for (let i = 0; i < M; i++) {
      h[i] = answer[SYMBOLS[i]] || 0;
      exH += h[i] * B[i];
      const b2 = B[i] * B[i];
      const vPred = pred.varP[i] * V_JENSEN + FIRST_STEP * Fv * b2;
      V[i] = (1 - W_BASE_V) * vPred + W_BASE_V * own.own[i];
      const baseEns = TIDE * tide.drift[i] + OWN * own.drift[i] + OWN_NEXT * own.nextDrift[i] + CURRENTS * currents.drift[i];
      D[i] = (1 - W_ENS) * pred.mu[i] + W_ENS * baseEns + 0.5 * (V[i] + Fv * b2);
    }
    const av = RISK + PULL, sF = av * Fv, link = 0.75 * pred.pairLink * sqrt(V[2] * V[5]), sC = av * link;
    const price = P0 * exp(max(-3, min(3, (rUsed - PACE * rt) / SPAN)));
    for (let i = 0; i < M; i++) {
      u[i] = prevW[i] - h[i];
      d[i] = u[i];
      const kk = costs[i] * pow(costs[i] / 0.006, SLOPE);
      let ca = kk / R_AWAY, cb = kk / R_BACK;
      if (rt === 0) ca = cb = kk * BOOST;
      else if (abs(u[i]) < 1e-7) cb = ca;
      const shift = (u[i] < 0 ? -1 : 1) * (ca - cb) * 0.5;
      fee[i] = (ca + cb) * 0.5;
      const totV = V[i] + Fv * B[i] * B[i];
      const grad = h[i] * V[i] + Fv * exH * B[i] + link * (i === 2 ? h[5] : i === 5 ? h[2] : 0);
      ra[i] = D[i] - RISK * grad - shift + L2_TRADE * V[i] * u[i];
      rv[i] = av * totV + L2_TRADE * V[i];
      pr[i] = price * max(0.25, min(4, pow(sqrt(totV) / 0.0085, P_VOL)));
    }
    const gross = projectGross(d, u, h, B, ra, rv, fee, pr, sF, sC);
    let dist = 0;
    const gDiv = max(1, gross);
    for (let i = 0; i < M; i++) {
      d[i] = (h[i] + d[i]) / gDiv - h[i];
      dist += abs(d[i]);
    }
    const reserve = RES_BASE + RES_DYN * exp(-(rt + 1) / RES_DECAY);
    const room = min(CAP, max(0, (rt + 1) * PACE + reserve - rUsed));
    const share = min(1, room / max(dist, 1e-10));
    const out = {};
    for (let i = 0; i < M; i++) {
      const units = trunc((h[i] + share * d[i]) * GRID);
      const wi = units / GRID;
      prevW[i] = wi;
      rUsed += abs(wi - h[i]);
      if (units !== 0) out[SYMBOLS[i]] = wi;
    }
    rt++;
    return out;
  }

  return (hour, answer, { tide, own }, costs) => {
    reconcile.observe(hour);
    for (let i = 0; i < M; i++) barsArr[i] = hour.bars[SYMBOLS[i]];
    currents.observe(barsArr);
    revision.observe(barsArr);
    const pred = feat.step(hour, tide, own, currents);
    if (!own) return answer;
    for (let i = 0; i < M; i++) { book[i] = answer[SYMBOLS[i]] || 0; trade[i] = costs[i] / HOLD; }
    weigh(tide, own);
    const from = held ?? book, pace = used / hours / PACE;
    const next = settle(Float64Array.from(from), { Q, a, held: from, trade, book }, AWAY * pace * pace);
    let base = answer;
    if (next.every(Number.isFinite)) {
      held = next;
      base = move();
    }
    const reference = reconcile.decide(tide, own, currents, costs, refine(pred, base, tide, own, costs), pred);
    return revision.decide(reference, { tide, own, currents, costs, pred });
  };
}
