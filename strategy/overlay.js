// Causal multi-horizon fast-drift & pool liquidity-flow trust-region overlay.
// Extracts GLS beta-adjusted cross-sectional returns and cross-sectionally demeaned pool depth trends,
// adapts component weights online via causal t-statistics, and solves a cost-aware L1 trust-region QP
// inside a strict L1 ball around the base strategy book.
import { createBothDrifts } from './both-drifts.js';
import { cheapest, distance, grossOf, settle } from './descent.js';
import { createLean } from './lean.js';
import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt, LN2 } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const HOUR_MS = 3600000;
const EVERY = 1;
const CAP = 0.095;
const LAMBDA = 80;
const HOLD = 16;
const ENTRY_MULT = 1.4;
const HEAD_ANCHOR = 0.55;
const SHRINK_DIAG = 0.25;
const MOM_SCALE = 0.06;
const DEP_SCALE = 0.04;
const SKIP_LAG1_W = 0.35;
const MOM_HLS = [10, 22, 54];
const MOM_WTS = [0.45, 0.35, 0.20];
const DEP_FAST_HL = 14;
const DEP_SLOW_HLS = [72, 168];
const DEP_WTS = [0.40, 0.60];

// The base book is the centre: the price on the distance from it is the lowest that keeps the move within the cap.
function solveTrustQP(mu, sigma, trade, held, book) {
  const Q = new Float64Array(M * M), problem = { Q, a: mu, held, trade, book };
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) Q[i * M + j] = LAMBDA * sigma[i][j];
  const w = held.slice();
  cheapest(w, (away) => settle(w, problem, away), (x) => distance(x, book) <= CAP);
  return clampToBall(w, book, CAP);
}

function clampToBall(w, center, cap) {
  const d = distance(w, center);
  if (d > cap) { const sc = cap / d; for (let i = 0; i < M; i++) w[i] = center[i] + sc * (w[i] - center[i]); }
  const g = grossOf(w);
  if (g > 1) { const sc = 1 / g; for (let i = 0; i < M; i++) w[i] *= sc; }
  return w;
}

function computeGlsResiduals(r, covMat, varSlow, nObs) {
  const xr = new Float64Array(M);
  if (nObs < 16) {
    let mkt = 0;
    for (let i = 0; i < M; i++) mkt += r[i] / M;
    for (let i = 0; i < M; i++) xr[i] = r[i] - mkt;
    return xr;
  }
  const b = new Float64Array(M);
  let mVar = 0, bMean = 0, num = 0, den = 0;
  for (let i = 0; i < M; i++) for (let l = 0; l < M; l++) mVar += covMat[i][l] / (M * M);
  for (let i = 0; i < M; i++) {
    let cIM = 0;
    for (let l = 0; l < M; l++) cIM += covMat[i][l] / M;
    b[i] = max(0.35, min(1.85, cIM / max(1e-8, mVar)));
    bMean += b[i] / M;
  }
  for (let i = 0; i < M; i++) {
    b[i] /= max(0.1, bMean);
    const wt = b[i] / max(1e-6, varSlow[i]);
    num += wt * r[i];
    den += wt * b[i];
  }
  const f = num / max(1e-8, den);
  for (let i = 0; i < M; i++) xr[i] = r[i] - b[i] * f;
  return xr;
}

function normaliseZeroMean(src, dst) {
  let mean = 0, ss = 0;
  for (let i = 0; i < M; i++) mean += src[i] / M;
  for (let i = 0; i < M; i++) { dst[i] = src[i] - mean; ss += dst[i] * dst[i]; }
  const inv = ss > 1e-10 ? 1 / sqrt(ss / M) : 0;
  for (let i = 0; i < M; i++) dst[i] *= inv;
}

function scoreCausal(prevList, pnlArr, varArr, xr, varSlow, decay) {
  for (let h = 0; h < prevList.length; h++) {
    let dp = 0;
    for (let i = 0; i < M; i++) dp += prevList[h][i] * (xr[i] / sqrt(max(1e-6, varSlow[i])));
    const cl = max(-4, min(4, dp));
    pnlArr[h] = decay * pnlArr[h] + cl;
    varArr[h] = decay * varArr[h] + cl * cl;
  }
}

function buildCovariance(covMat, varFast, varSlow) {
  const vScale = Float64Array.from({ length: M }, (_, i) => sqrt(max(1, min(2.5, varFast[i] / max(1e-6, varSlow[i])))));
  return Array.from({ length: M }, (_, i) => {
    const row = new Float64Array(M);
    for (let l = 0; l < M; l++) {
      const base = i === l ? max(1e-6, covMat[i][i] * (1 + 0.1 * SHRINK_DIAG)) : (1 - SHRINK_DIAG) * covMat[i][l];
      row[l] = base * vScale[i] * vScale[l];
    }
    return row;
  });
}

function addWeightedSignal(muV2, sigList, baseWts, pnlArr, varArr, scale, floorW, baseBias, covMat) {
  let wSum = 0;
  const wts = new Float64Array(sigList.length);
  for (let h = 0; h < sigList.length; h++) {
    const tSt = pnlArr[h] / sqrt(max(1e-6, varArr[h]));
    wts[h] = baseWts[h] * max(floorW, min(2.2, baseBias + 0.35 * tSt));
    wSum += wts[h];
  }
  if (wSum <= 1e-8) return;
  for (let h = 0; h < sigList.length; h++) {
    const wh = scale * (wts[h] / wSum);
    for (let i = 0; i < M; i++) muV2[i] += wh * sigList[h][i] * sqrt(max(1e-6, covMat[i][i]));
  }
}

function quantiseGuarded(vec, headBook) {
  if (!vec.every(Number.isFinite)) return headBook;
  const g = grossOf(vec), sc = g > 1 ? 1 / g : 1, out = {};
  let moveQ = 0;
  for (let i = 0; i < M; i++) {
    const q = Math.trunc(vec[i] * sc * GRID);
    moveQ += abs(q - Math.round((headBook[SYMBOLS[i]] || 0) * GRID));
    if (q !== 0) out[SYMBOLS[i]] = q / GRID;
  }
  return moveQ <= 96000 ? out : headBook;
}

function updateReturnState(st, r) {
  st.nObs++;
  const xr = computeGlsResiduals(r, st.covMat, st.varSlow, st.nObs);
  if (st.nObs > 24) {
    scoreCausal(st.prevMom, st.momPnl, st.momVar, xr, st.varSlow, 0.992);
    scoreCausal(st.prevDep, st.depPnl, st.depVar, xr, st.varSlow, 0.995);
  }
  const aCov = st.nObs < 60 ? 1 / max(10, st.nObs) : 0.015;
  const rc = new Float64Array(M), curZ = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    const sd = sqrt(max(1e-6, st.varSlow[i]));
    rc[i] = max(-3.5 * sd, min(3.5 * sd, r[i]));
    const r2 = rc[i] * rc[i];
    st.varSlow[i] = st.nObs === 1 ? max(1e-5, r[i] * r[i]) : 0.96 * st.varSlow[i] + 0.04 * r2;
    st.varFast[i] = st.nObs === 1 ? max(1e-5, r[i] * r[i]) : 0.85 * st.varFast[i] + 0.15 * r2;
    curZ[i] = max(-3.5, min(3.5, xr[i] / sd));
  }
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) st.covMat[i][j] = (1 - aCov) * st.covMat[i][j] + aCov * rc[i] * rc[j];
  for (let h = 0; h < MOM_HLS.length; h++) {
    const a = 1 - exp(-LN2 / MOM_HLS[h]);
    for (let i = 0; i < M; i++) st.momEmas[h][i] = (1 - a) * st.momEmas[h][i] + a * ((1 - SKIP_LAG1_W) * curZ[i] + SKIP_LAG1_W * st.lag1Z[i]);
    normaliseZeroMean(st.momEmas[h], st.prevMom[h]);
  }
  st.lag1Z.set(curZ);
}

function updateDepthState(st, xLogD) {
  const aFast = 1 - exp(-LN2 / DEP_FAST_HL);
  for (let i = 0; i < M; i++) st.depFast[i] = (1 - aFast) * st.depFast[i] + aFast * xLogD[i];
  for (let d = 0; d < DEP_SLOW_HLS.length; d++) {
    const a = 1 - exp(-LN2 / DEP_SLOW_HLS[d]);
    for (let i = 0; i < M; i++) {
      st.depEmas[d][i] = (1 - a) * st.depEmas[d][i] + a * xLogD[i];
      st.tmpDiff[i] = st.depFast[i] - st.depEmas[d][i];
    }
    normaliseZeroMean(st.tmpDiff, st.prevDep[d]);
  }
}

/** Create causal trust-region overlay state for fast-drift and pool liquidity-flow alpha; readOwnDrifts gives own-drift.js's reading of an hour. */
export function createOverlay(readOwnDrifts) {
  const st = {
    lpPrev: new Float64Array(M),
    varSlow: new Float64Array(M).fill(1e-4),
    varFast: new Float64Array(M).fill(1e-4),
    covMat: Array.from({ length: M }, (_, i) => { const row = new Float64Array(M); row[i] = 1e-4; return row; }),
    momEmas: MOM_HLS.map(() => new Float64Array(M)),
    depEmas: DEP_SLOW_HLS.map(() => new Float64Array(M)),
    depFast: new Float64Array(M),
    prevMom: MOM_HLS.map(() => new Float64Array(M)),
    prevDep: DEP_SLOW_HLS.map(() => new Float64Array(M)),
    momPnl: new Float64Array(MOM_HLS.length),
    momVar: new Float64Array(MOM_HLS.length).fill(1e-6),
    depPnl: new Float64Array(DEP_SLOW_HLS.length),
    depVar: new Float64Array(DEP_SLOW_HLS.length).fill(1e-6),
    lag1Z: new Float64Array(M),
    tmpDiff: new Float64Array(M),
    nObs: 0,
  };
  const lean = createLean(readOwnDrifts), both = createBothDrifts(readOwnDrifts);
  let sigma = null, held = new Float64Array(M), ready = false, carried = false, hasHeld = false, elapsed = -1;

  function observe(hour, lp) {
    const logD = new Float64Array(M), xLogD = new Float64Array(M);
    let filled = false, meanD = 0;
    lean.observe(hour);
    both.observe(hour, lp);
    for (let i = 0; i < M; i++) {
      const bar = hour.bars[SYMBOLS[i]];
      if (bar.filled) filled = true;
      logD[i] = log(max(1, bar.c_depth[0]));
      meanD += logD[i] / M;
    }
    for (let i = 0; i < M; i++) xLogD[i] = logD[i] - meanD;
    if (!ready) {
      st.depFast.set(xLogD);
      for (let d = 0; d < DEP_SLOW_HLS.length; d++) st.depEmas[d].set(xLogD);
      st.lpPrev.set(lp);
      carried = filled;
      ready = true;
      return;
    }
    if (!filled && !carried) {
      const r = Float64Array.from({ length: M }, (_, i) => lp[i] - st.lpPrev[i]);
      updateReturnState(st, r);
    }
    updateDepthState(st, xLogD);
    st.lpPrev.set(lp);
    carried = filled;
  }

  function decide(hourT, costs, headBook, active) {
    if (!active) return headBook;
    elapsed++;
    const hVec = Float64Array.from(SYMBOLS, (s) => headBook[s] || 0);
    if (!hasHeld) { held.set(hVec); hasHeld = true; }
    if (elapsed === 0 || ((hourT / HOUR_MS) % 24) % EVERY === 0) {
      sigma = buildCovariance(st.covMat, st.varFast, st.varSlow);
      const muV2 = new Float64Array(M), muEff = new Float64Array(M);
      addWeightedSignal(muV2, st.prevMom, MOM_WTS, st.momPnl, st.momVar, MOM_SCALE, 0.05, 0.70, st.covMat);
      addWeightedSignal(muV2, st.prevDep, DEP_WTS, st.depPnl, st.depVar, DEP_SCALE, 0.0, 0.65, st.covMat);
      for (let i = 0; i < M; i++) {
        let sH = 0;
        for (let l = 0; l < M; l++) sH += sigma[i][l] * hVec[l];
        muEff[i] = HEAD_ANCHOR * LAMBDA * sH + muV2[i];
      }
      const hEff = elapsed === 0 ? HOLD * ENTRY_MULT : HOLD;
      const kCost = Float64Array.from(costs, (c) => c / hEff);
      held = solveTrustQP(muEff, sigma, kCost, held, hVec);
    } else {
      held = clampToBall(held, hVec, CAP);
    }
    return both.decide(lean.decide(quantiseGuarded(held, headBook), costs), sigma, costs);
  }

  return { observe, decide };
}
