// Summit V4 drift & risk model: depth-denoised Student-t (nu=2.0) residual GLS slow-drift,
// asymmetric-vol & pool-depth stress covariance, and 3-sigma winsorized causal persistence gating.
import { SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const DRIFT_DECAY = Math.exp(-Math.LN2 / 144);
const ALPHA_COV = 1 - Math.exp(-Math.LN2 / 48);
const ALPHA_VS = 1 - Math.exp(-Math.LN2 / 48);
const ALPHA_VF_UP = 1 - Math.exp(-Math.LN2 / 4);
const ALPHA_VF_DN = 1 - Math.exp(-Math.LN2 / 16);
const ALPHA_DEP = 1 - Math.exp(-Math.LN2 / 120);
const STUDENT_NU = 2.0;
const DRIFT_DEPTH_BETA = 1.5;
const COV_SHRINK = 0.25;
const COV_CLIP = 3.0;
const SYM_DEPTH_BETA = 2.5;
const MKT_DEPTH_BETA = 0.5;
const SHADOW_DECAY = 0.992;
const SHADOW_CLIP = 3.0;

/** Create causal state for Student-t residual drift, shrinkage covariance, stress, and persistence. */
export function createDriftState() {
  const cov = Array.from({ length: M }, () => new Array(M).fill(0));
  for (let i = 0; i < M; i++) cov[i][i] = 1e-4;
  return {
    bars: 0,
    lpPrev: new Array(M).fill(0),
    varSlow: new Array(M).fill(1e-4),
    varFast: new Array(M).fill(1e-4),
    cov,
    avgLogDepth: new Array(M).fill(0),
    symDepthDev: new Array(M).fill(0),
    mktDepthDev: 0,
    driftNum: new Array(M).fill(0),
    driftDen: new Array(M).fill(0),
    shadowW: new Array(M).fill(0),
    shadowPnl: 0,
    shadowVar: 1e-8,
    shadowWt: 0,
    shadowN: 0,
  };
}

function updateDepth(st, hour) {
  let mktDev = 0;
  for (let i = 0; i < M; i++) {
    const bar = hour.bars[SYMBOLS[i]];
    const ld = Math.log(bar.c_depth[0] > 0 ? bar.c_depth[0] : 1);
    st.avgLogDepth[i] = st.bars === 0 ? ld : (1 - ALPHA_DEP) * st.avgLogDepth[i] + ALPHA_DEP * ld;
    st.symDepthDev[i] = ld - st.avgLogDepth[i];
    mktDev += st.symDepthDev[i] / M;
  }
  st.mktDepthDev = mktDev;
}

function updateShadow(st, rets) {
  if (st.bars < 48) return;
  let sr = 0;
  for (let i = 0; i < M; i++) sr += st.shadowW[i] * rets[i];
  if (st.shadowWt > 10) {
    const barSd = Math.sqrt(Math.max(st.shadowVar / st.shadowWt, 1e-8));
    sr = Math.max(-SHADOW_CLIP * barSd, Math.min(SHADOW_CLIP * barSd, sr));
  }
  st.shadowPnl = SHADOW_DECAY * st.shadowPnl + sr;
  st.shadowVar = SHADOW_DECAY * st.shadowVar + sr * sr;
  st.shadowWt = SHADOW_DECAY * st.shadowWt + 1;
  st.shadowN += 1;
}

function refreshShadowWeights(st) {
  if (st.bars < 47) return;
  const est = new Array(M);
  let mean = 0;
  for (let i = 0; i < M; i++) {
    est[i] = st.driftDen[i] > 0 ? st.driftNum[i] / st.driftDen[i] : 0;
    mean += est[i];
  }
  mean /= M;
  let gross = 0;
  const sw = new Array(M);
  for (let i = 0; i < M; i++) {
    sw[i] = (est[i] - mean) / Math.sqrt(Math.max(st.varSlow[i], 1e-6));
    gross += Math.abs(sw[i]);
  }
  for (let i = 0; i < M; i++) st.shadowW[i] = gross > 0 ? sw[i] / gross : 0;
}

function updateDriftAccum(st, rets, mktRet, hour) {
  for (let i = 0; i < M; i++) {
    if (hour.bars[SYMBOLS[i]].filled) continue;
    const vLag = Math.max(st.varSlow[i], st.varFast[i]);
    const sd = Math.sqrt(Math.max(vLag, 1e-7));
    const resid = rets[i] - mktRet;
    const z = resid / sd;
    const depW = Math.exp(DRIFT_DEPTH_BETA * Math.min(0, st.symDepthDev[i]));
    const wt = (((STUDENT_NU + 1) / (STUDENT_NU + z * z)) / Math.max(vLag, 1e-6)) * depW;
    st.driftNum[i] = DRIFT_DECAY * st.driftNum[i] + wt * resid;
    st.driftDen[i] = DRIFT_DECAY * st.driftDen[i] + wt;
  }
}

function updateCovAndVol(st, rets, hour) {
  const clipped = new Array(M);
  for (let i = 0; i < M; i++) {
    const sd = Math.sqrt(Math.max(st.varSlow[i], 1e-7));
    clipped[i] = Math.max(-COV_CLIP * sd, Math.min(COV_CLIP * sd, rets[i]));
  }
  const first = st.bars === 1;
  for (let i = 0; i < M; i++) {
    if (!hour.bars[SYMBOLS[i]].filled) {
      const r2 = clipped[i] * clipped[i];
      st.varSlow[i] = first ? Math.max(r2, 1e-6) : (1 - ALPHA_VS) * st.varSlow[i] + ALPHA_VS * r2;
      const af = r2 > st.varFast[i] ? ALPHA_VF_UP : ALPHA_VF_DN;
      st.varFast[i] = first ? Math.max(r2, 1e-6) : (1 - af) * st.varFast[i] + af * r2;
    }
    for (let j = 0; j < M; j++) {
      const prod = clipped[i] * clipped[j];
      const init = i === j ? Math.max(prod, 1e-6) : 0;
      st.cov[i][j] = first ? init : (1 - ALPHA_COV) * st.cov[i][j] + ALPHA_COV * prod;
    }
  }
}

/** Update all causal drift, volatility, covariance, depth-stress, and shadow-persistence trackers. */
export function updateDriftState(st, hour, lp) {
  updateDepth(st, hour);
  if (st.bars > 0) {
    const rets = new Array(M);
    let mktRet = 0;
    for (let i = 0; i < M; i++) {
      rets[i] = lp[i] - st.lpPrev[i];
      mktRet += rets[i] / M;
    }
    updateShadow(st, rets);
    updateDriftAccum(st, rets, mktRet, hour);
    refreshShadowWeights(st);
    updateCovAndVol(st, rets, hour);
  }
  for (let i = 0; i < M; i++) st.lpPrev[i] = lp[i];
  st.bars += 1;
}

/** Cross-sectionally demeaned hourly residual drift forecast vector. */
export function driftAlpha(st) {
  const raw = new Array(M);
  let mean = 0;
  for (let i = 0; i < M; i++) {
    raw[i] = st.driftDen[i] > 0 ? st.driftNum[i] / st.driftDen[i] : 0;
    mean += raw[i];
  }
  mean /= M;
  for (let i = 0; i < M; i++) raw[i] -= mean;
  return raw;
}

/** Causal online confidence multiplier from winsorized shadow slow-drift persistence. */
export function driftConfidence(st) {
  if (st.shadowN < 72) return 1;
  const tStat = st.shadowPnl / Math.sqrt(Math.max(st.shadowVar, 1e-12));
  return Math.max(0.25, Math.min(1.6, 0.72 + 0.4 * tStat));
}

function meanOffDiagCorr(cov) {
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < M; i++) {
    for (let j = i + 1; j < M; j++) {
      const denom = Math.sqrt(Math.max(cov[i][i] * cov[j][j], 1e-14));
      sum += cov[i][j] / denom;
      cnt += 1;
    }
  }
  return cnt > 0 ? Math.max(0, Math.min(0.9, sum / cnt)) : 0;
}

/** Stress-adjusted constant-correlation shrinkage covariance matrix for L1-QP optimization. */
export function stressCovariance(st) {
  const avgCorr = meanOffDiagCorr(st.cov);
  const mktDepMult = Math.exp(-MKT_DEPTH_BETA * Math.min(0, st.mktDepthDev));
  const scale = new Array(M);
  for (let i = 0; i < M; i++) {
    const fVol = Math.sqrt(Math.max(1, st.varFast[i] / Math.max(st.varSlow[i], 1e-7)));
    const fDep = Math.exp(-0.5 * SYM_DEPTH_BETA * Math.min(0, st.symDepthDev[i]));
    scale[i] = fVol * fDep;
  }
  const out = Array.from({ length: M }, () => new Array(M).fill(0));
  for (let i = 0; i < M; i++) {
    for (let j = 0; j < M; j++) {
      const target = avgCorr * Math.sqrt(Math.max(st.cov[i][i] * st.cov[j][j], 1e-14));
      const base = i === j ? st.cov[i][i] + 1e-7 : (1 - COV_SHRINK) * st.cov[i][j] + COV_SHRINK * target;
      out[i][j] = base * scale[i] * scale[j] * mktDepMult;
    }
  }
  return out;
}
