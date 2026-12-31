// Secondary baseline causal drift and persistence sleeve sharing depth observations.
import { clipReturns, fillDemeanedRatio, makeMat, stepCovRow, stepVolPair } from './risk.js';
import { SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const DRIFT_DECAY = Math.exp(-Math.LN2 / 144);
const NU = 2.0;
const DEPTH_BETA = 1.5;
const CLIP_SIGMA = 3.0;
const SH_DECAY = 0.992;
// Drift half-life bank: model-average [144, 288, 576, 1152]h by shadow t-stat.
const BANK_HLS = [144, 288, 576, 1152];
const BANK_DECAYS = BANK_HLS.map(hl => Math.exp(-Math.LN2 / hl));

/** Create causal state for the secondary baseline sleeve. */
export function createAnchorState() {
  const cov = makeMat(M, M);
  for (let i = 0; i < M; i++) cov[i][i] = 1e-4;
  return {
    bars: 0,
    lpPrev: new Array(M).fill(0),
    varSlow: new Array(M).fill(1e-4),
    varFast: new Array(M).fill(1e-4),
    cov,
    driftNum: new Array(M).fill(0),
    driftDen: new Array(M).fill(0),
    shadowW: new Array(M).fill(0),
    shadowPnl: 0,
    shadowVar: 1e-8,
    shadowWt: 0,
    shadowN: 0,
    bankNum: BANK_HLS.map(() => new Array(M).fill(0)),
    bankDen: BANK_HLS.map(() => new Array(M).fill(0)),
    bankW: BANK_HLS.map(() => new Array(M).fill(0)),
    bankPnl: new Array(BANK_HLS.length).fill(0),
    bankVar: new Array(BANK_HLS.length).fill(1e-8),
    bankWt: new Array(BANK_HLS.length).fill(0),
    rets: new Array(M).fill(0),
    clipped: new Array(M).fill(0),
    raw: new Array(M).fill(0),
    scale: new Array(M).fill(1),
    outCov: makeMat(M, M),
  };
}

function stepAnchorShadow(st) {
  if (st.bars < 48) return;
  let sr = 0;
  for (let i = 0; i < M; i++) sr += st.shadowW[i] * st.rets[i];
  if (st.shadowWt > 10) {
    const barSd = Math.sqrt(Math.max(st.shadowVar / st.shadowWt, 1e-8));
    sr = Math.max(-CLIP_SIGMA * barSd, Math.min(CLIP_SIGMA * barSd, sr));
  }
  st.shadowPnl = SH_DECAY * st.shadowPnl + sr;
  st.shadowVar = SH_DECAY * st.shadowVar + sr * sr;
  st.shadowWt = SH_DECAY * st.shadowWt + 1;
  st.shadowN += 1;
  for (let b = 0; b < BANK_HLS.length; b++) {
    let br = 0;
    for (let i = 0; i < M; i++) br += st.bankW[b][i] * st.rets[i];
    if (st.bankWt[b] > 10) {
      const sd = Math.sqrt(Math.max(st.bankVar[b] / st.bankWt[b], 1e-8));
      br = Math.max(-CLIP_SIGMA * sd, Math.min(CLIP_SIGMA * sd, br));
    }
    st.bankPnl[b] = SH_DECAY * st.bankPnl[b] + br;
    st.bankVar[b] = SH_DECAY * st.bankVar[b] + br * br;
    st.bankWt[b] = SH_DECAY * st.bankWt[b] + 1;
  }
}

function stepAnchorWeights(st) {
  if (st.bars < 47) return;
  const est = fillDemeanedRatio(st.driftNum, st.driftDen, st.raw);
  let gross = 0;
  for (let i = 0; i < M; i++) {
    est[i] /= Math.sqrt(Math.max(st.varSlow[i], 1e-6));
    gross += Math.abs(est[i]);
  }
  for (let i = 0; i < M; i++) st.shadowW[i] = gross > 0 ? est[i] / gross : 0;
  const tmp = new Array(M).fill(0);
  for (let b = 0; b < BANK_HLS.length; b++) {
    const e2 = fillDemeanedRatio(st.bankNum[b], st.bankDen[b], tmp);
    let g2 = 0;
    for (let i = 0; i < M; i++) { e2[i] /= Math.sqrt(Math.max(st.varSlow[i], 1e-6)); g2 += Math.abs(e2[i]); }
    for (let i = 0; i < M; i++) st.bankW[b][i] = g2 > 0 ? e2[i] / g2 : 0;
  }
}

function stepAnchorCov(st, hour) {
  clipReturns(st.rets, st.varSlow, st.clipped);
  const first = st.bars === 1;
  for (let i = 0; i < M; i++) {
    if (!hour.bars[SYMBOLS[i]].filled) {
      stepVolPair(st.varSlow, st.varFast, i, st.clipped[i] * st.clipped[i], first);
    }
    stepCovRow(st.cov[i], st.clipped, i, first);
  }
}

/** Update the secondary baseline state for the current bar. */
export function updateAnchorState(st, hour, lp, symDepthDev) {
  if (st.bars > 0) {
    let mktRet = 0;
    for (let i = 0; i < M; i++) {
      st.rets[i] = lp[i] - st.lpPrev[i];
      mktRet += st.rets[i] / M;
    }
    stepAnchorShadow(st);
    for (let i = 0; i < M; i++) {
      if (hour.bars[SYMBOLS[i]].filled) continue;
      const vLag = Math.max(st.varSlow[i], st.varFast[i]);
      const resid = st.rets[i] - mktRet;
      const z = resid / Math.sqrt(Math.max(vLag, 1e-7));
      const wt = (((NU + 1) / (NU + z * z)) / Math.max(vLag, 1e-6)) * Math.exp(DEPTH_BETA * Math.min(0, symDepthDev[i]));
      st.driftNum[i] = DRIFT_DECAY * st.driftNum[i] + wt * resid;
      st.driftDen[i] = DRIFT_DECAY * st.driftDen[i] + wt;
      for (let b = 0; b < BANK_HLS.length; b++) {
        st.bankNum[b][i] = BANK_DECAYS[b] * st.bankNum[b][i] + wt * resid;
        st.bankDen[b][i] = BANK_DECAYS[b] * st.bankDen[b][i] + wt;
      }
    }
    stepAnchorWeights(st);
    stepAnchorCov(st, hour);
  }
  for (let i = 0; i < M; i++) st.lpPrev[i] = lp[i];
  st.bars += 1;
}

/** Expected return vector for the secondary baseline sleeve. */
export function anchorAlpha(st) {
  const tmp = new Array(M).fill(0), out = new Array(M).fill(0);
  const weights = BANK_HLS.map((_, b) => {
    if (st.shadowN < 72) return 1;
    const t = st.bankPnl[b] / Math.sqrt(Math.max(st.bankVar[b], 1e-12));
    return Math.exp(Math.max(-2, Math.min(2, t)));
  });
  const tot = weights.reduce((a, b) => a + b, 0);
  for (let b = 0; b < BANK_HLS.length; b++) {
    const e2 = fillDemeanedRatio(st.bankNum[b], st.bankDen[b], tmp);
    for (let i = 0; i < M; i++) out[i] += (weights[b] / tot) * e2[i];
  }
  // Log-drift alpha needs the 0.5*variance term to price simple returns.
  let meanVar = 0;
  for (let i = 0; i < M; i++) meanVar += st.varSlow[i] / M;
  for (let i = 0; i < M; i++) out[i] += 0.5 * (st.varSlow[i] - meanVar);
  return out;
}

/** Persistence confidence multiplier for the secondary baseline sleeve. */
export function anchorConfidence(st) {
  if (st.shadowN < 72) return 1;
  const tStat = st.shadowPnl / Math.sqrt(Math.max(st.shadowVar, 1e-12));
  return Math.max(0.25, Math.min(1.6, 0.72 + 0.4 * tStat));
}
