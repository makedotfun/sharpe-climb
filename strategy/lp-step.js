// Final beta-neutral, LP-inflow and HAR-variance refinement anchored to joint-step.js via two-level convex settlement.
import { createCurrents } from './currents.js';
import { grossOf, settle } from './descent.js';
import { createDualHar } from './dual-har.js';
import { JITOSOL, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';

const { abs, max, min, sign, trunc } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const WINDOW = 504;

const W_TIDE = 0.22;
const W_OWN = 0.18;
const W_NEXT = 0.18;
const W_CURR = 0.096;
const W_TILT = 0.30;
const DUAL_W = 0.25;
const LP72_W = 0.04;
const HAR_W = 0.30;
const TM_W = 0.50;
const WHOLE = 185;
const MKT_SHARE = 0.15;
const DEP_OWN = 40;
const DEP_MKT = 40;
const HOLD = 12;
const AWAY = 0.00030;
const LEAN = 0.8;
const J0_CAP = 0.25;
const SPIKE_Z = 2.5;
const SPIKE_DAMP = 0.55;

function betaNeutralise(mu, betas, own) {
  let num = 0, den = 0;
  for (let i = 0; i < M; i++) {
    const b = betas[i], wt = 1 / max(1e-7, own[i]);
    num += wt * b * mu[i];
    den += wt * b * b;
  }
  const f = num / max(1e-12, den);
  for (let i = 0; i < M; i++) mu[i] -= betas[i] * f;
}

function quantiseBook(w, j0Cap, isFirst) {
  if (isFirst && j0Cap > 0) {
    const g0 = grossOf(w);
    if (g0 > j0Cap) {
      const s0 = j0Cap / g0;
      for (let i = 0; i < M; i++) w[i] *= s0;
    }
  }
  const gross = grossOf(w), scale = gross > 1 ? 1 / gross : 1;
  const out = {};
  for (let i = 0; i < M; i++) {
    const units = trunc(w[i] * scale * GRID);
    if (units !== 0) out[SYMBOLS[i]] = units / GRID;
  }
  return out;
}

/** Returns a function refining joint-step's book with LP inflow, orthogonal DualV2, HAR variance, and beta-neutral QP. */
export function createLpStep() {
  const currents = createCurrents();
  const dualHar = createDualHar();
  const Q = new Float64Array(M * M), a = new Float64Array(M), trade = new Float64Array(M);
  const book = new Float64Array(M), own = new Float64Array(M), mu = new Float64Array(M), outVec = new Float64Array(M);
  let held = new Float64Array(M);
  let elapsed = 0;

  function buildProblem(signals, costs) {
    const { tide, own: ownS, tiltAlpha } = signals;
    for (let i = 0; i < M; i++) {
      const baseVar = (1 - TM_W) * ownS.own[i] + TM_W * tide.own[i];
      own[i] = (1 - HAR_W) * baseVar + HAR_W * (ownS.own[i] * dualHar.harRel[i]);
      const e5 = W_TIDE * tide.drift[i] + W_OWN * ownS.drift[i] + W_NEXT * ownS.nextDrift[i]
        + W_CURR * currents.drift[i] + W_TILT * tiltAlpha[i];
      let mVal = (1 - DUAL_W) * e5 + DUAL_W * (dualHar.driftU[i] + dualHar.driftV[i]) + LP72_W * dualHar.lp72[i];
      const z = dualHar.z1[i];
      if (abs(z) > SPIKE_Z && sign(mVal) === sign(z) && held[i] * sign(mVal) >= 0) mVal *= SPIKE_DAMP;
      mu[i] = mVal;
    }
    betaNeutralise(mu, tide.betas, own);
    const left = max(1, WINDOW - elapsed), hEff = max(1, min(HOLD, left));
    for (let i = 0; i < M; i++) {
      trade[i] = costs[i] / hEff;
      a[i] = mu[i];
      for (let l = 0; l < M; l++) {
        const mktCov = 0.5 * (tide.betas[i] * tide.betas[l] * tide.market + ownS.beta[i] * ownS.beta[l] * ownS.market);
        let cov = MKT_SHARE * mktCov + (i === l ? own[i] : 0);
        if ((i === JITOSOL && l === SOL) || (i === SOL && l === JITOSOL)) cov += ownS.pairCov;
        const depCov = DEP_MKT * mktCov + (i === l ? DEP_OWN * own[i] : 0);
        Q[i * M + l] = WHOLE * cov + depCov;
        if (depCov !== 0) a[i] += depCov * book[l];
      }
    }
  }

  return (hour, answer, signals, costs, active) => {
    const bars = SYMBOLS.map((s) => hour.bars[s]);
    currents.observe(bars);
    dualHar.observe(bars);
    if (!active || !signals.own || !signals.tide || !signals.tiltAlpha) return answer;
    for (let i = 0; i < M; i++) book[i] = answer[SYMBOLS[i]] || 0;
    buildProblem(signals, costs);
    const next = settle(held.slice(), { Q, a, held, trade, book }, AWAY);
    if (!next.every(Number.isFinite)) return answer;
    held = next;
    for (let i = 0; i < M; i++) outVec[i] = book[i] + LEAN * (held[i] - book[i]);
    const isFirst = elapsed === 0;
    elapsed++;
    return quantiseBook(outVec, J0_CAP, isFirst);
  };
}
