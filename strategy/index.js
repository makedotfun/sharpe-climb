// Daily cost-aware multi-sleeve portfolio strategy with causal return and risk estimation.
import { anchorAlpha, anchorConfidence, createAnchorState, updateAnchorState } from './anchor.js';
import { applyAdaptiveBand, stepChallengerQP } from './challenger.js';
import { createChallengerState, snapshotPreDrift, updateChallengerState } from './challenger-state.js';
import { createDriftState, driftAlpha, driftConfidence, updateDriftState } from './drift.js';
import { solveL1QP } from './optimizer.js';
import { baseStressCovariance, stressCovariance } from './risk.js';
import { FEE_BPS, REFERENCE_TRADE_USDC, SLIPPAGE_BPS, SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const GRID = 1000000;
const HOUR_MS = 3600000;
const MOM_REB_MS = 168 * HOUR_MS;
const QP_MS = 24 * HOUR_MS;
const ANCHOR_W = 0.35;
const ANCHOR_MOM = 0.2;
const PRIM_MOM = 0.06;
const MOM_DAMP = 0.55;
const QP_CAP = 1.0;
const ANCHOR_GAMMA = 12.2;
const PRIM_GAMMA = 11.6;
const COST_MULT = 0.11;
const INIT_COST_MULT = 0.018;
const INIT_L2 = 2.4;
const DAILY_L2 = 1.8;
const L2_EXIT_MULT = 0.35;
const MIN_WARMUP = 168;
const OUTER_HEAD_W = 0.5;

function estimateCost(symbol, bar) {
  const fee = FEE_BPS[symbol] ?? 4;
  let impact = 0;
  for (const depth of bar.c_depth) {
    if (depth > 0) impact += REFERENCE_TRADE_USDC / depth;
  }
  return (fee + SLIPPAGE_BPS) / 10000 + impact;
}

function normaliseBook(srcA, wA, srcB, wB, out) {
  let gross = 0;
  for (let i = 0; i < M; i++) {
    out[i] = wA * srcA[i] + wB * srcB[i];
    gross += Math.abs(out[i]);
  }
  const scale = gross > 1 ? 1 / gross : 1;
  for (let i = 0; i < M; i++) out[i] = Math.trunc(out[i] * scale * GRID) / GRID;
}

function quantiseWeights(vec) {
  let gross = 0;
  for (let i = 0; i < M; i++) gross += Math.abs(vec[i]);
  const scale = gross > 1 ? 1 / gross : 1;
  const out = {};
  for (let i = 0; i < M; i++) {
    const q = Math.trunc(vec[i] * scale * GRID);
    if (q !== 0) out[SYMBOLS[i]] = q / GRID;
  }
  return out;
}

function demeanedLogRet(closes, win) {
  const rets = new Array(M).fill(null);
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < M; i++) {
    const arr = closes[i];
    if (arr.length > win) {
      rets[i] = Math.log(arr[arr.length - 1] / arr[arr.length - 1 - win]);
      sum += rets[i];
      cnt += 1;
    }
  }
  if (cnt < 2) return null;
  const mean = sum / cnt;
  for (let i = 0; i < M; i++) {
    if (rets[i] !== null) rets[i] -= mean;
  }
  return rets;
}

function computeMomentumBook(closes) {
  const sc = new Array(M).fill(0);
  const d168 = demeanedLogRet(closes, 168);
  const d336 = demeanedLogRet(closes, 336);
  for (let i = 0; i < M; i++) {
    if (d168 !== null && d168[i] !== null) sc[i] += d168[i];
    if (d336 !== null && d336[i] !== null) sc[i] += 2 * d336[i];
  }
  let gross = 0;
  for (let i = 0; i < M; i++) gross += Math.abs(sc[i]);
  if (gross <= 0) return null;
  return sc.map((x) => x / gross);
}

function createBaselineSleeve() {
  const closes = Array.from({ length: M }, () => []);
  const drift = createDriftState();
  const anchor = createAnchorState();
  const anchorBook = new Array(M).fill(0);
  const primBook = new Array(M).fill(0);
  const combined = new Array(M).fill(0);
  const headVec = new Array(M).fill(0);
  let rawMom = new Array(M).fill(0);
  let dampMom = new Array(M).fill(0);
  let momInit = false;
  let lastMomReb = -1e15;
  let anchorQp = new Array(M).fill(0);
  let anchorWork = new Array(M).fill(0);
  let primQp = new Array(M).fill(0);
  let primWork = new Array(M).fill(0);
  let qpReady = false;

  return {
    drift,
    headVec,
    step(hour, cNow, lp, costs) {
      for (let i = 0; i < M; i++) {
        closes[i].push(cNow[i]);
        if (closes[i].length > 500) closes[i].shift();
      }
      updateDriftState(drift, hour, cNow, lp);
      updateAnchorState(anchor, hour, lp, drift.symDepthDev);

      let changed = false;
      if (hour.t - lastMomReb >= MOM_REB_MS) {
        const nextMom = computeMomentumBook(closes);
        if (nextMom !== null) {
          rawMom = nextMom;
          if (momInit) {
            for (let i = 0; i < M; i++) dampMom[i] = MOM_DAMP * dampMom[i] + (1 - MOM_DAMP) * nextMom[i];
          } else {
            for (let i = 0; i < M; i++) dampMom[i] = nextMom[i];
            momInit = true;
          }
          lastMomReb = hour.t;
          changed = true;
        }
      }
      const qpTrig = drift.bars >= MIN_WARMUP && (!qpReady || hour.t % QP_MS === 0);
      if (qpTrig) {
        const cm = qpReady ? COST_MULT : INIT_COST_MULT;
        const aMu = anchorAlpha(anchor);
        const aCov = baseStressCovariance(anchor, drift.symDepthDev, drift.mktDepthDev);
        const nextA = solveL1QP(aMu, aCov, costs, anchorQp, ANCHOR_GAMMA / anchorConfidence(anchor), cm, QP_CAP, 0, 0, anchorWork);
        anchorWork = anchorQp;
        anchorQp = nextA;

        const conf = driftConfidence(drift);
        const pMu = driftAlpha(drift, conf);
        const pCov = stressCovariance(drift);
        const l2Enter = qpReady ? DAILY_L2 : INIT_L2;
        const l2Exit = qpReady ? DAILY_L2 * L2_EXIT_MULT : INIT_L2;
        const nextP = solveL1QP(pMu, pCov, costs, primQp, PRIM_GAMMA / conf, cm, QP_CAP, l2Enter, l2Exit, primWork);
        primWork = primQp;
        primQp = nextP;
        qpReady = true;
        changed = true;
      }
      if (changed) {
        normaliseBook(rawMom, ANCHOR_MOM, anchorQp, 1 - ANCHOR_MOM, anchorBook);
        normaliseBook(dampMom, PRIM_MOM, primQp, 1 - PRIM_MOM, primBook);
        let gross = 0;
        for (let i = 0; i < M; i++) {
          combined[i] = ANCHOR_W * anchorBook[i] + (1 - ANCHOR_W) * primBook[i];
          gross += Math.abs(combined[i]);
        }
        const scale = gross > 1 ? 1 / gross : 1;
        for (let i = 0; i < M; i++) headVec[i] = Math.trunc(combined[i] * scale * GRID) / GRID;
      }
      return qpTrig;
    },
  };
}

export function createStrategy() {
  const baseline = createBaselineSleeve();
  const chal = createChallengerState();
  const cNow = new Array(M).fill(0);
  const lp = new Array(M).fill(0);
  const costs = new Array(M).fill(0);
  const target = new Array(M).fill(0);
  let book = {};

  return {
    onBar(hour) {
      for (let i = 0; i < M; i++) {
        const bar = hour.bars[SYMBOLS[i]];
        cNow[i] = bar.c;
        lp[i] = Math.log(bar.c);
        costs[i] = estimateCost(SYMBOLS[i], bar);
      }
      const barsBefore = baseline.drift.bars;
      snapshotPreDrift(chal, baseline.drift);
      const qpTrig = baseline.step(hour, cNow, lp, costs);
      updateChallengerState(chal, baseline.drift, hour, cNow, lp, barsBefore);

      if (qpTrig) {
        const { tUse, lateEntered } = stepChallengerQP(chal, baseline.drift, baseline.headVec, costs);
        for (let i = 0; i < M; i++) {
          target[i] = OUTER_HEAD_W * baseline.headVec[i] + (1 - OUTER_HEAD_W) * chal.chalVec[i];
        }
        applyAdaptiveBand(chal, baseline.drift, target, costs, tUse, lateEntered);
        chal.hasEntered = true;
        for (let i = 0; i < M; i++) chal.curBook[i] = target[i];
        book = quantiseWeights(chal.curBook);
      }
      return { ...book };
    },
  };
}
