import { SYMBOLS } from './universe.js';

const MIX = [
  [0.12, 0.35, 0.32, 0.24, 0.975, 0.952], [0.18, 0.56, 0.42, 0.3, 0.975, 0.95], [0.18, 0.3, 0.52, 0.36, 0.972, 0.948],
  [0.23, 0.52, 0.4, 0.32, 0.974, 0.952], [0.23, 0.34, 0.54, 0.4, 0.972, 0.946], [0.28, 0.58, 0.42, 0.34, 0.974, 0.954],
  [0.28, 0.36, 0.48, 0.38, 0.97, 0.948], [0.22, 0.56, 0.29, 0.24, 0.975, 0.968], [0.27, 0.38, 0.28, 0.28, 0.975, 0.968],
  [0.31, 0.62, 0.25, 0.21, 0.975, 0.968], [0.06, 0.2, 0.25, 0.12, 0.975, 0.968], [0.2, 0.42, 0.48, 0.28, 0.962, 0.945],
  [0.2, 0.68, 0.08, 0.16, 0.982, 0.975], [0.14, 0.45, 0.05, 0.14, 0.98, 0.972],
];

const { exp, log, log1p, max, min, sqrt } = Math;
const M = SYMBOLS.length;
const KM = MIX.length;
const KMM = KM * M;
const D120 = exp(-1 / 120);
const D300 = exp(-1 / 300);
const MIX_U = Float64Array.from(MIX, (m) => sqrt(max(1e-6, 1 - m[1] * m[1] - m[2] * m[2])));
const MIX_S = Float64Array.from(MIX, (m) => m[0]);
const MIX_X = Float64Array.from(MIX, (m) => m[1]);
const MIX_Y = Float64Array.from(MIX, (m) => m[2]);
const MIX_E = Float64Array.from(MIX, (m) => m[3]);
const MIX_D1 = Float64Array.from(MIX, (m) => m[4]);
const MIX_D2 = Float64Array.from(MIX, (m) => m[5]);
const MIX_D11 = Float64Array.from(MIX_D1, (d) => d * d);
const MIX_D12 = Float64Array.from(MIX_D1, (d, idx) => d * MIX_D2[idx]);
const MIX_D22 = Float64Array.from(MIX_D2, (d) => d * d);
const MIX_SX = Float64Array.from(MIX, (m) => m[0] * m[1]);
const MIX_SU = Float64Array.from(MIX, (m, idx) => m[0] * MIX_U[idx]);
const MIX_SY = Float64Array.from(MIX, (m) => m[0] * m[2]);
const MIX_2E = Float64Array.from(MIX, (m) => 2 * m[3]);

const snip = (x, m) => (x < -m ? -m : x > m ? m : x);
const clip = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

export function med8(arr, tmp) {
  for (let i = 0; i < M; i++) {
    const v = arr[i];
    let j = i - 1;
    while (j >= 0 && tmp[j] > v) { tmp[j + 1] = tmp[j]; j--; }
    tmp[j + 1] = v;
  }
  return 0.5 * (tmp[3] + tmp[4]);
}

function fitFactor(dev, beta, noise, usable, vm) {
  let f = 0;
  const invVm = 1 / max(1e-10, vm);
  for (let it = 0; it < 3; it++) {
    let num = 0, den = invVm;
    for (let i = 0; i < M; i++) {
      const e = dev[i] - beta[i] * f;
      const w = (usable[i] * 7) / (5 * noise[i] + e * e);
      num += w * beta[i] * dev[i];
      den += w * beta[i] * beta[i];
    }
    f = num / den;
  }
  return f;
}

export function createObsFilter() {
  const wArr = new Float64Array(KM);
  const hArr = new Float64Array(KMM), vArr = new Float64Array(KMM);
  const hhArr = new Float64Array(KMM).fill(1), hvArr = new Float64Array(KMM), vvArr = new Float64Array(KMM).fill(1);
  const e2vArr = new Float64Array(KMM), gArr = new Float64Array(M).fill(1);
  const dCum = new Float64Array(M), firstD = new Float64Array(M), innerD = new Float64Array(M), oldD = new Float64Array(M);
  const mean = new Float64Array(M), sqr = new Float64Array(M), dev = new Float64Array(M), noise = new Float64Array(M);
  const usable = new Float64Array(M), obsBarErr = new Float64Array(M), vals = new Float64Array(M), dLevel = new Float64Array(M);
  const slSc120 = new Float64Array(M), slIn120 = new Float64Array(M), slSc300 = new Float64Array(M), slIn300 = new Float64Array(M);
  const slow120 = new Float64Array(M), slow300 = new Float64Array(M), wt = new Float64Array(KM);
  const pDep = new Float64Array(M), pHid = new Float64Array(M), pVol = new Float64Array(M);
  const pVarM = new Float64Array(M), pAmp = new Float64Array(M), pV = new Float64Array(M);
  let cumDep = 0.03, cumDepSq = 0.036, pairXY = 11.25, pairXX = 25, pairYY = 25, pairH2 = 0, pairH5 = 0;

  function priorPass() {
    let high = -1e30, totW = 0;
    for (let mk = 0; mk < KM; mk++) if (wArr[mk] > high) high = wArr[mk];
    mean.fill(0);
    sqr.fill(0);
    for (let mk = 0; mk < KM; mk++) {
      const w = exp(max(-50, wArr[mk] - high));
      wt[mk] = w;
      totW += w;
      const s = MIX_S[mk], x = MIX_X[mk], y = MIX_Y[mk], e2 = MIX_2E[mk], u = MIX_U[mk];
      const ws = w * s, base = mk * M;
      for (let i = 0; i < M; i++) {
        const idx = base + i, vi = vArr[idx], ev = exp(e2 * vi);
        e2vArr[idx] = ev;
        mean[i] += ws * (x * oldD[i] + u * hArr[idx] - y * vi);
        sqr[i] += w * ev;
      }
    }
    const invW = 1 / totW;
    for (let i = 0; i < M; i++) { mean[i] *= invW; sqr[i] *= invW; }
  }

  function updateSymbolModels(i, oD, gVal, lvl, val, valAdj, varFactor, baseOwnV, beta, vm, barV, retI, commonBias) {
    const b2vm = beta * beta * vm, glvl = gVal * lvl, r2 = retI * retI;
    for (let mk = 0; mk < KM; mk++) {
      const idx = mk * M + i;
      const s = MIX_S[mk], x = MIX_X[mk], y = MIX_Y[mk], eta = MIX_E[mk], u = MIX_U[mk];
      let hi = hArr[idx], vi = vArr[idx], hhi = hhArr[idx], hvi = hvArr[idx], vvi = vvArr[idx];
      const expect = s * (x * oD + u * hi - y * vi);
      const nv = glvl * e2vArr[idx], er = val - expect, energy = (er * er) / nv, prec = 7 / (4 + energy);
      wArr[mk] += 0.3 * (-0.5 * log(nv) - 3.5 * log1p(energy * 0.25));

      const erLoc = valAdj - expect, nvLoc = nv * varFactor, pLoc = 7 / (4 + (erLoc * erLoc) / nvLoc);
      const uu = s * u, vv = -s * y;
      let aa = hhi * uu + hvi * vv, bb = hvi * uu + vvi * vv;
      let dd = 1 / max(1e-10, nvLoc / pLoc + uu * aa + vv * bb);
      hi += aa * erLoc * dd; vi += bb * erLoc * dd;
      hhi -= aa * aa * dd; hvi -= aa * bb * dd; vvi -= bb * bb * dd;

      const e1r = prec * energy - 1, ee1 = (e1r < -2.8 ? -2.8 : e1r > 2.8 ? 2.8 : e1r) / 1.35;
      aa = hvi * eta; bb = vvi * eta;
      dd = 1 / max(1e-10, 1 / 1.35 + eta * bb);
      hi += aa * ee1 * dd; vi += bb * ee1 * dd;
      hhi -= aa * aa * dd; hvi -= aa * bb * dd; vvi -= bb * bb * dd;

      const indiv = nv * baseOwnV, totV = indiv + b2vm;
      const z2r = r2 / max(1e-10, totV), rSeen = 1 - (0.132 * z2r) / (1 + 0.16 * z2r);
      const evr = log(max(1e-9, barV / rSeen) / totV) + 0.2 - 0.65 * commonBias;
      const erV = evr < -1.8 ? -1.8 : evr > 1.8 ? 1.8 : evr;
      const kv = (2 * eta * indiv) / totV;
      wArr[mk] -= (0.08 * erV * erV) / (0.68 + kv * vvi * kv);
      aa = hvi * kv; bb = vvi * kv;
      dd = 1 / max(1e-10, 0.68 + kv * bb);
      hArr[idx] = hi + aa * erV * dd;
      vArr[idx] = vi + bb * erV * dd;
      hhArr[idx] = hhi - aa * aa * dd;
      hvArr[idx] = hvi - aa * bb * dd;
      vvArr[idx] = vvi - bb * bb * dd;
    }
  }

  function updatePair(k, okBar, lvl) {
    if (k > 0 && okBar) {
      const z2 = snip((vals[2] - mean[2]) / sqrt(max(0.05, lvl * sqr[2])), 3.5);
      const z5 = snip((vals[5] - mean[5]) / sqrt(max(0.05, lvl * sqr[5])), 3.5);
      pairXY = 0.996 * pairXY + z2 * z5;
      pairXX = 0.996 * pairXX + z2 * z2;
      pairYY = 0.996 * pairYY + z5 * z5;
    }
    const pairLink = clip(pairXY / sqrt(max(1e-6, pairXX * pairYY)), 0, 0.8);
    if (k > 0 && okBar) {
      const invSd = 1 / sqrt(max(0.25, 1 - pairLink * pairLink));
      const sc = sqrt(max(0.05, lvl * 0.5 * (sqr[2] + sqr[5])));
      const d2 = ((vals[2] - pairLink * vals[5]) / sc) * invSd;
      const d5 = ((vals[5] - pairLink * vals[2]) / sc) * invSd;
      pairH2 = 0.955 * pairH2 + 0.045 * (d2 / (1 + (d2 * d2) / 5));
      pairH5 = 0.955 * pairH5 + 0.045 * (d5 / (1 + (d5 * d5) / 5));
    }
    return pairLink;
  }

  function posteriorPass(needOut) {
    let high = -1e30, totW = 0;
    for (let mk = 0; mk < KM; mk++) if (wArr[mk] > high) high = wArr[mk];
    for (let mk = 0; mk < KM; mk++) {
      wArr[mk] = 0.995 * max(-20, wArr[mk] - high);
      wt[mk] = exp(wArr[mk]);
      totW += wt[mk];
    }
    if (!needOut) return;
    const invW = 1 / totW;
    for (let mk = 0; mk < KM; mk++) wt[mk] *= invW;
    for (let i = 0; i < M; i++) {
      let d0 = 0, d1 = 0, d2 = 0, vm2 = 0, amp0 = 0, v0 = 0;
      const gi = gArr[i], oi = oldD[i];
      for (let mk = 0; mk < KM; mk++) {
        const idx = mk * M + i, p = wt[mk], vi = vArr[idx];
        d0 += p * MIX_SX[mk] * oi;
        d1 += p * MIX_SU[mk] * hArr[idx];
        d2 -= p * MIX_SY[mk] * vi;
        vm2 += p * gi * exp(MIX_2E[mk] * vi);
        amp0 += p * MIX_S[mk];
        v0 += p * vi;
      }
      pDep[i] = d0; pHid[i] = d1; pVol[i] = d2; pVarM[i] = vm2; pAmp[i] = amp0; pV[i] = v0;
      slow120[i] = slSc120[i] / (slIn120[i] + 180);
      slow300[i] = slSc300[i] / (slIn300[i] + 220);
    }
  }

  function decaySymbol(i) {
    for (let mk = 0; mk < KM; mk++) {
      const idx = mk * M + i;
      const nh = hArr[idx] * MIX_D1[mk];
      hArr[idx] = nh < -3.5 ? -3.5 : nh > 3.5 ? 3.5 : nh;
      const nv = vArr[idx] * MIX_D2[mk];
      vArr[idx] = nv < -3.25 ? -3.25 : nv > 3.25 ? 3.25 : nv;
      hhArr[idx] = 1 + MIX_D11[mk] * (hhArr[idx] - 1);
      hvArr[idx] *= MIX_D12[mk];
      vvArr[idx] = 1 + MIX_D22[mk] * (vvArr[idx] - 1);
    }
  }

  const outObj = {
    pDep, pHid, pVol, pVarM, pAmp, pV, dLevel, slow120, slow300,
    depthSd: 0.033, pairLink: 0.45, pairH2: 0, pairH5: 0,
  };

  function step(k, ret, depStep, depSqMean, barV, baseOwnV, baseSd, beta, lvl, vm, okBar, tmpSort, needOut) {
    priorPass();
    for (let i = 0; i < M; i++) {
      dev[i] = ret[i] - mean[i] * baseSd[i];
      noise[i] = gArr[i] * lvl * sqr[i] * baseOwnV[i];
      usable[i] = okBar ? (i === 2 || i === 5 ? 0.72 : 1) : 0;
      const totPred = noise[i] + beta[i] * beta[i] * vm;
      const z2r = (ret[i] * ret[i]) / max(1e-10, totPred);
      const rSeen = 1 - (0.132 * z2r) / (1 + 0.16 * z2r);
      obsBarErr[i] = log(max(1e-9, barV[i] / rSeen) / max(1e-10, totPred)) + 0.2;
    }
    const commonBias = med8(obsBarErr, tmpSort);
    const f = fitFactor(dev, beta, noise, usable, vm);
    cumDep += depSqMean;
    cumDepSq += depSqMean;
    const scDep = sqrt((cumDep / (k + 33)) * 21);
    const depthSd = max(0.012, sqrt(cumDepSq / (k + 37)));
    for (let i = 0; i < M; i++) {
      vals[i] = (ret[i] - beta[i] * f) / baseSd[i];
      slSc120[i] *= D120; slIn120[i] *= D120;
      slSc300[i] *= D300; slIn300[i] *= D300;
      if (k > 0 && okBar) {
        const nvS = max(0.05, gArr[i] * lvl * sqr[i]), z = vals[i], wtS = 9 / (8 + (z * z) / nvS), sInf = 0.818 / nvS;
        slSc120[i] += (wtS * z) / nvS; slIn120[i] += sInf;
        slSc300[i] += (wtS * z) / nvS; slIn300[i] += sInf;
      }
    }
    const pairLink = updatePair(k, okBar, lvl);

    for (let i = 0; i < M; i++) {
      if (k > 1) innerD[i] += dCum[i];
      dCum[i] += depStep[i];
      if (k === 0) firstD[i] = dCum[i];
      dLevel[i] = dCum[i] / depthSd;
      const center = (firstD[i] + dCum[i] + innerD[i] / 42) / (2 + max(0, k - 1) / 42);
      const nxt = snip((dCum[i] - center) / scDep, 3.25);
      if (k > 0 && usable[i] > 0) {
        const isPair = i === 2 || i === 5, other = i === 2 ? 5 : 2;
        const valAdj = isPair ? vals[i] - pairLink * (vals[other] - mean[other]) : vals[i];
        const varFactor = isPair ? max(0.36, 1 - pairLink * pairLink) : 1;
        updateSymbolModels(i, oldD[i], gArr[i], lvl, vals[i], valAdj, varFactor, baseOwnV[i], beta[i], vm, barV[i], ret[i], commonBias);
        const dVal = vals[i] - mean[i];
        const hit = (dVal * dVal) / max(0.02, lvl * sqr[i]);
        gArr[i] = max(0.1, 0.04 + 0.886 * gArr[i] + 0.074 * min(14 * gArr[i], hit));
      }
      decaySymbol(i);
      oldD[i] = nxt;
    }
    posteriorPass(needOut);
    outObj.depthSd = depthSd;
    outObj.pairLink = pairLink;
    outObj.pairH2 = pairH2;
    outObj.pairH5 = pairH5;
    return outObj;
  }

  return { step };
}
