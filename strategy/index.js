// Climb 2: Pair the head's weekly momentum book (20%) with a depth-denoised Student-t (nu=2.0)
// slow-drift L1-QP sleeve (80%) with asymmetric-vol/depth stress covariance and winsorized persistence gating.
// The sleeve is the better book: it is rebuilt daily on robust residual drifts with its costs in the objective, while
// the momentum book trades its whole weekly turn at full cost, so most of the gross goes to the sleeve.
import { createDriftState, driftAlpha, driftConfidence, stressCovariance, updateDriftState } from './drift.js';
import { solveL1QP } from './optimizer.js';
import { FEE_BPS, REFERENCE_TRADE_USDC, SLIPPAGE_BPS, SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const GRID = 1000000;
const HOUR_MS = 3600000;
const MOM_REB_MS = 168 * HOUR_MS;
const QP_MS = 24 * HOUR_MS;
const HEAD_SHARE = 0.05;
const QP_CAP = 1.0;
const GAMMA = 13.5;
const COST_MULT = 0.11;
const INIT_COST_MULT = 0.018;
const MIN_WARMUP = 168;

function estimateCost(symbol, bar) {
  const fee = FEE_BPS[symbol] ?? 4;
  let impact = 0;
  for (const depth of bar.c_depth) {
    if (depth > 0) impact += REFERENCE_TRADE_USDC / depth;
  }
  return (fee + SLIPPAGE_BPS) / 10000 + impact;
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

export function createStrategy() {
  const closes = Array.from({ length: M }, () => []);
  const drift = createDriftState();
  let momVec = new Array(M).fill(0);
  let lastMomReb = -1e15;
  let qpVec = new Array(M).fill(0);
  let qpReady = false;
  let book = {};

  return {
    onBar(hour) {
      const lp = new Array(M);
      const costs = new Array(M);
      for (let i = 0; i < M; i++) {
        const bar = hour.bars[SYMBOLS[i]];
        lp[i] = Math.log(bar.c);
        costs[i] = estimateCost(SYMBOLS[i], bar);
        closes[i].push(bar.c);
        if (closes[i].length > 400) closes[i].shift();
      }
      updateDriftState(drift, hour, lp);

      let changed = false;
      if (hour.t - lastMomReb >= MOM_REB_MS) {
        const nextMom = computeMomentumBook(closes);
        if (nextMom !== null) {
          momVec = nextMom;
          lastMomReb = hour.t;
          changed = true;
        }
      }
      const qpTrig = drift.bars >= MIN_WARMUP && (!qpReady || hour.t % QP_MS === 0);
      if (qpTrig) {
        const mu = driftAlpha(drift);
        const cov = stressCovariance(drift);
        const effGamma = GAMMA / driftConfidence(drift);
        const cm = qpReady ? COST_MULT : INIT_COST_MULT;
        qpVec = solveL1QP(mu, cov, costs, qpVec, effGamma, cm, QP_CAP);
        qpReady = true;
        changed = true;
      }
      if (changed) {
        const combined = new Array(M);
        for (let i = 0; i < M; i++) {
          combined[i] = HEAD_SHARE * momVec[i] + (1 - HEAD_SHARE) * qpVec[i];
        }
        book = quantiseWeights(combined);
      }
      return { ...book };
    },
  };
}
