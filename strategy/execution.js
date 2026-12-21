// Reprice the daily reference in the posterior risk metric, trading from actual inventory.
import { SYMBOLS } from './universe.js';
import { clip, dot } from './posterior.js';

const REF_CALM = 0.57;
const REF_STRESS = 0.38;
const GAMMA = 26.5;
const SYNC_GAMMA = 22.5;
const JS_MULT = 1.35;
const FEE_MULT = 1.25;
const BAND = 2.8;
const STEP_DAY = 1.0;
const STEP_INIT = 1.0;
const HEAD_ANCHOR = 0.2;
const DAY_MS = 86400000;

const gross = w => {
  let s = 0;
  for (let i = 0; i < w.length; i++) s += Math.abs(w[i]);
  return s;
};

// Reflect about zero so the old weight is nonnegative. The two kinks are at 0 and P.
function leg(a, v, k, p, lambda) {
  const sign = p < 0 ? -1 : 1;
  const P = p * sign;
  const r = a * sign;
  if (r > v * P + k + lambda) return sign * ((r - k - lambda) / v);
  if (r >= v * P - k + lambda) return p;
  if (r > lambda - k) return sign * ((r + k - lambda) / v);
  if (r > -lambda - k) return 0;
  return sign * ((r + k + lambda) / v);
}

// For a fixed gross price, solve u = factorVariance * beta' w(u).
// JITOSOL and SOL share part of their own shocks. That shared variance is a signed cross term,
// not a diagonal inflation of both legs: same-sign legs pay it, a hedged pair does not. The two
// legs are settled against each other, as in the final book, instead of charged JS_MULT apiece.
function atPrice({ a, v, beta, fees, prev, factorVariance, cross }, lambda) {
  let lo = -0.02;
  let hi = 0.02;
  const w = new Array(8).fill(0);
  for (let j = 0; j < 20; j++) {
    const u = 0.5 * (lo + hi);
    for (let i = 0; i < 8; i++) w[i] = leg(a[i] - u * beta[i], v[i], fees[i], prev[i], lambda);
    for (let sweep = 0; sweep < 50; sweep++) {
      const before = w[2];
      w[2] = leg(a[2] - u * beta[2] - cross * w[5], v[2], fees[2], prev[2], lambda);
      w[5] = leg(a[5] - u * beta[5] - cross * w[2], v[5], fees[5], prev[5], lambda);
      if (Math.abs(w[2] - before) < 1e-15) break;
    }
    if (dot(w, beta) * factorVariance > u) lo = u;
    else hi = u;
  }
  return w;
}

function constrained(problem) {
  let w = atPrice(problem, 0);
  if (gross(w) <= 1) return w;
  let lo = 0;
  let hi = 0.001;
  while (gross(atPrice(problem, hi)) > 1 && hi < 0.064) hi *= 2;
  for (let j = 0; j < 24; j++) {
    const mid = 0.5 * (lo + hi);
    const candidate = atPrice(problem, mid);
    if (gross(candidate) > 1) lo = mid;
    else {
      hi = mid;
      w = candidate;
    }
  }
  return w;
}

function objective(f, d, costs, prev, direction, isInit, dayFloat) {
  const refW = REF_CALM + f.stress * (REF_STRESS - REF_CALM);
  let gamma = (f.uncertain ? GAMMA : SYNC_GAMMA) * (1 + 1.5 * f.stress) / clip(1 + f.trend, 0.7, 1.3);
  gamma *= clip((f.ratio / 1.65) ** (0.75 * f.stress), 0.6, 1.5);
  const v = new Array(8);
  for (let i = 0; i < 8; i++) {
    const variance = f.risk[i];
    v[i] = gamma * (variance * (variance / 0.000025) ** 0.15);
  }
  const horizon = (isInit ? 432 : 192) * clip((22 - dayFloat) / 5, 0.3, 1);
  const stressFee = 1 + 0.6 * f.stress;
  const fees = new Array(8);
  for (let i = 0; i < 8; i++) fees[i] = (FEE_MULT * costs[i] / horizon) * stressFee;
  const beta = f.beta;
  const a = new Array(8);
  for (let i = 0; i < 8; i++) a[i] = (1 - refW) * f.mu[i] + refW * v[i] * d[i];
  // Gate the spread tilt by its estimated signal-to-noise ratio.
  const strength = clip(Math.abs(f.pair) / f.pairScale - 1.75, 0, 1);
  const tilt = 0.2 * f.pair * strength;
  a[2] += tilt;
  a[5] -= tilt;
  const projection = dot(a, beta) / dot(beta, beta);
  const factorVariance = 0.7 * gamma * f.mv ** 2;
  const referenceBeta = dot(d, beta);
  for (let i = 0; i < 8; i++) {
    const signal = (a[i] - projection * beta[i]) / (0.00008 + v[i] * 0.04);
    direction[i] = Math.tanh(signal + (prev[i] * 15 + 0.5 * direction[i]));
    a[i] += 0.34e-4 * direction[i] + refW * factorVariance * beta[i] * referenceBeta;
  }
  const cross = (JS_MULT - 1) * Math.sqrt(v[2] * v[5]);
  // The reference book's implied returns carry the same cross term, so it stays the optimum
  // of the reference share of the objective under the corrected risk metric.
  a[2] += refW * cross * d[5];
  a[5] += refW * cross * d[2];
  return { a, v, beta, fees, prev, factorVariance, cross };
}

/** The reference keeps its own inventory. Only the final weights reach the market. */
export function createExecution() {
  const prev = new Array(8).fill(0);
  const direction = prev.slice();
  const out = prev.slice();
  let calls = 0;
  let startT = 0;
  return (f, reference, rawHead, costs, hourT) => {
    const isInit = calls === 0;
    if (isInit) startT = hourT;
    const dayFloat = (hourT - startT) / DAY_MS;
    const d = SYMBOLS.map(s => reference[s] || 0);
    const target = constrained(objective(f, d, costs, prev, direction, isInit, dayFloat));
    const isEdgeEntry = !f.isMid && f.edge < 0;
    const step = isInit ? STEP_INIT : (isEdgeEntry ? 1.0 : STEP_DAY);
    const trade = new Array(8);
    for (let i = 0; i < 8; i++) {
      const delta = target[i] - prev[i];
      if (!isInit && Math.abs(delta) < BAND * costs[i]) trade[i] = prev[i];
      else trade[i] = prev[i] + step * delta;
    }
    const scale = 1 / Math.max(1, gross(trade));
    for (let i = 0; i < 8; i++) {
      prev[i] = trade[i] * scale;
      out[i] = (1 - HEAD_ANCHOR) * prev[i] + HEAD_ANCHOR * (rawHead[SYMBOLS[i]] || 0);
    }
    calls++;
    return out;
  };
}
