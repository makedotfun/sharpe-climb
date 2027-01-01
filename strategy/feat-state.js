import { createObsFilter, med8 } from './obs-filter.js';
import { SYMBOLS } from './universe.js';

const W_MU = Float64Array.from([
  0.105452, 0.118476, 0.03308, 0.182052, 0.088715, 0.106204, 0.253132, 0.178544, 0.007526, -0.023514, 0.00532, 0.001329, -0.025311, 0.003076, 0.015097, -0.009575, -0.013065, 0.002791, -0.000842, -0.02928, -0.035414,
  -0.015706, 0.064258, -0.037666, -0.00641, 0.045003, -0.030482, 0.003187, -0.047357, -0.063386, -0.008064, -0.00223, 0.007535, 0.042097, 0.059537, 0.024554, -0.002131, 0.039802, 0.003458, 0.004763, 0.171841, 0.042822,
  0.405329, -0.022967, -0.020622, 0.041702, 0.037061, -0.058222, 0.007079, 0.186361, 0.016928, 0.050431, -0.000152, -0.011971, -0.043502, -0.030584, -0.0687, -0.027388, -0.04038, -0.0297, -0.045856, -0.006012, -0.021275,
  0.180275, 0.005075, 0.052355, 0.015747, 0.027964, 0.042201, -0.051293, 0.056977, 0.008852, 0.058569, -0.025425, 0.00169, 0.041526, -0.02001, -0.026626, 0.116151, 0.03999, 0.066035, 0.062582, 0.00567, -0.017959,
  -0.022892, 0.102991, -0.013069, 0.032752, 0.050291, 0.108475, -0.002471, 0.00736, -0.031356, 0.141678, 0.021041, 0.037828, -0.027918, 0.120342, 0.004986, 0.012136, 0.004064, 0.009515, 0.119479, -0.032155,
]);
const W_VAR = Float64Array.from([-0.092941, 0.393191, 0.209841, 0.089367, 0.360669, 0.00548, 0.432402, 0.04081, 0.131662, 0.215516, -0.10996, 0.279195, -0.010543, 0.029714, -0.019219, -0.028538, -0.013375, 0.0717, -0.069151, 0.155357, 0.010493, -0.134577, 0.029564, -0.085927, 0.188332]);
const W_F = Float64Array.from([-0.024904, 0.576684, 0.356477, 0.035373, 0.410891, -0.134689, 0.108445, -0.09214, 0.07999, -0.070657, 0.059799, 0.089965, -0.035992, 0.021243]);

const { abs, cos, exp, floor, log, max, min, PI, sign, sin, sqrt, tanh } = Math;
const M = SYMBOLS.length, RANGE_MEAN = 0.5566, FIRST_STEP_V = 11 / 144;
const clip = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const snip = (x, m) => (x < -m ? -m : x > m ? m : x);
const EMA_SPECS = [
  ['Shock15', 15], ['Shock4', 4], ['Shock32', 32], ['DepSq122', 122], ['D39', 39], ['D8', 8], ['D14', 14], ['D84', 84], ['D140', 140], ['DLev20', 20], ['DLev70', 70], ['DLev140', 140], ['Drv3', 3], ['Drv5', 5],
  ['Drv17', 17], ['Drv140', 140], ['Pr8', 8], ['Pr30', 30], ['Pr140', 140], ['Vh7', 7], ['Vh30', 30], ['Vh140', 140], ['Br11', 11], ['Br140', 140], ['Sc4', 4], ['Sc18', 18], ['Sc48', 48], ['Tail15', 15],
  ['Pos20', 20], ['Rob3', 3], ['Rob14', 14], ['Rob49', 49], ['Res14', 14], ['Sgn14', 14], ['Bnd14', 14], ['Sqz14', 14], ['Sqz49', 49], ['VarRel6', 6], ['VarRel14', 14], ['Calm5', 5], ['Calm14', 14],
  ['Calm49', 49], ['Sr14', 14], ['Near8', 8], ['Bar2', 2], ['Bar5', 5], ['Bar45', 45], ['Bar140', 140], ['Clv18', 18], ['Clv48', 48], ['DS69', 69], ['LS56', 56], ['DL52', 52],
];
const N_EMA = EMA_SPECS.length, EMA_A = Float64Array.from(EMA_SPECS, ([, sp]) => exp(-1 / sp)), EMA_B = Float64Array.from(EMA_A, (a) => 1 - a);
const muBuf = new Float64Array(104), vBuf = new Float64Array(25), drv5 = new Float64Array(5), gts7 = new Float64Array(7);

function makeScalarEma(span) {
  const a = exp(-1 / span), b = 1 - a;
  let s = 0, p = 1;
  return (x) => { p *= a; s = a * s + b * x; return s / (1 - p); };
}

function createEmaBank() {
  const st = new Float64Array(N_EMA * M), outBuf = new Float64Array(N_EMA * M), ps = new Float64Array(N_EMA).fill(1), out = {};
  for (let s = 0; s < N_EMA; s++) out[EMA_SPECS[s][0]] = outBuf.subarray(s * M, (s + 1) * M);
  function runRange(from, to, srcs) {
    for (let s = from; s < to; s++) {
      const a = EMA_A[s], b = EMA_B[s], np = ps[s] * a, inv = 1 / (1 - np), off = s * M, x = srcs[s];
      ps[s] = np;
      for (let i = 0; i < M; i++) { const idx = off + i, v = a * st[idx] + b * x[i]; st[idx] = v; outBuf[idx] = v * inv; }
    }
  }
  return { out, runRange };
}

function scoreSymbol(i, p, b) {
  const {
    obs, o, ownDrift, ownNext, ownOwn, tideDrift, tideOwn, baseOwnV, stress, gMag, dvSelf, pathDep,
    fmEma, logVf, logNextSeas, barMed2, barMed6, barMed24, barDiff, phaseTrend, lev12, pSumMean, sCurrMean, sAggMean,
  } = p;
  const s0 = b.baseSd[i], sOwn = ownDrift[i] / s0, sOwnN = ownNext[i] / s0, sTide = tideDrift[i] / s0;
  const sCurr = b.sCurrArr[i], agg = b.sAggArr[i], pSum = b.pSumArr[i];
  const hpDrv3 = o.Drv3[i] - o.Drv140[i], hpDrv5 = o.Drv5[i] - o.Drv140[i], hpDrv17 = o.Drv17[i] - o.Drv140[i];
  const hpPr8 = o.Pr8[i] - o.Pr140[i], hpPr30 = o.Pr30[i] - o.Pr140[i], hpVh7 = o.Vh7[i] - o.Vh140[i], hpVh30 = o.Vh30[i] - o.Vh140[i], hpBr11 = o.Br11[i] - o.Br140[i];
  const depth = 0.75 * o.D39[i], dSlope70 = (obs.dLevel[i] - o.DLev70[i]) * 0.25, latent = -0.35 * hpDrv5 - 0.25 * hpPr8;
  const slow = o.Sc18[i], tail = o.Tail15[i], pairSig = i === 2 ? obs.pairH2 : i === 5 ? obs.pairH5 : 0;
  const gAmp = (obs.pAmp[i] - 0.2) * 8, gRelDS = tanh(o.DS69[i] * 40);
  let c = 0;
  muBuf[c++] = sOwn; muBuf[c++] = sOwnN; muBuf[c++] = sTide; muBuf[c++] = sCurr;
  muBuf[c++] = obs.pDep[i]; muBuf[c++] = obs.pHid[i]; muBuf[c++] = obs.pVol[i]; muBuf[c++] = pSum;
  muBuf[c++] = o.Sc4[i]; muBuf[c++] = slow; muBuf[c++] = o.Sc48[i]; muBuf[c++] = tail; muBuf[c++] = o.Pos20[i];
  muBuf[c++] = depth; muBuf[c++] = o.D8[i] - o.D140[i]; muBuf[c++] = o.D14[i] - o.D140[i];
  muBuf[c++] = o.D84[i] - o.D140[i]; muBuf[c++] = dSlope70; muBuf[c++] = (obs.dLevel[i] - o.DLev20[i]) * 0.35;
  muBuf[c++] = hpDrv5; muBuf[c++] = hpDrv17; muBuf[c++] = hpPr8; muBuf[c++] = hpPr30; muBuf[c++] = hpVh7; muBuf[c++] = hpBr11;
  muBuf[c++] = latent; muBuf[c++] = -o.VarRel6[i] * 0.32; muBuf[c++] = o.Rob3[i]; muBuf[c++] = o.Rob14[i]; muBuf[c++] = o.Rob49[i];
  muBuf[c++] = o.Res14[i]; muBuf[c++] = o.Sgn14[i]; muBuf[c++] = o.Bnd14[i]; muBuf[c++] = o.Sqz14[i]; muBuf[c++] = o.Sqz49[i];
  muBuf[c++] = o.VarRel14[i]; muBuf[c++] = o.Calm14[i]; muBuf[c++] = o.Calm49[i];
  muBuf[c++] = o.Sr14[i]; muBuf[c++] = o.Near8[i]; muBuf[c++] = b.beta[i] * fmEma * 0.2; muBuf[c++] = hpVh30;
  drv5[0] = pSum; drv5[1] = agg; drv5[2] = slow; drv5[3] = depth; drv5[4] = latent;
  gts7[0] = gAmp; gts7[1] = stress; gts7[2] = tanh(log(max(0.05, obs.pVarM[i])));
  gts7[3] = gRelDS; gts7[4] = tanh(o.LS56[i] * 18); gts7[5] = gMag; gts7[6] = log(0.25 + 0.75 * o.Shock15[i]);
  for (let d = 0; d < 5; d++) for (let g = 0; g < 7; g++) muBuf[c++] = drv5[d] * gts7[g];
  muBuf[c++] = obs.pDep[i] * gRelDS; muBuf[c++] = obs.pHid[i] * gAmp; muBuf[c++] = obs.pVol[i] * 0.4 * obs.pV[i];
  muBuf[c++] = tail * latent; muBuf[c++] = tail * depth; muBuf[c++] = agg * dvSelf * 20;
  muBuf[c++] = dSlope70 * pathDep; muBuf[c++] = pSum * tanh(o.DL52[i] * 45);
  muBuf[c++] = pairSig; muBuf[c++] = pairSig * obs.pairLink;
  muBuf[c++] = (sOwn - sTide) * gRelDS; muBuf[c++] = (sCurr - sOwn) * gAmp;
  muBuf[c++] = sOwn * abs(sOwn) * 3; muBuf[c++] = sTide * abs(sTide) * 3; muBuf[c++] = pSum * barMed6;
  muBuf[c++] = obs.slow120[i]; muBuf[c++] = obs.slow300[i]; muBuf[c++] = obs.slow120[i] * (1 - 0.75 * stress); muBuf[c++] = obs.slow120[i] * phaseTrend;
  muBuf[c++] = o.Clv18[i]; muBuf[c++] = o.Clv48[i]; muBuf[c++] = hpDrv3; muBuf[c++] = o.Calm5[i];
  muBuf[c++] = (obs.dLevel[i] - o.DLev140[i]) * 0.2; muBuf[c++] = pSum - pSumMean; muBuf[c++] = sCurr - sCurrMean; muBuf[c] = agg - sAggMean;
  let ms = 0;
  for (let j = 0; j < 104; j++) { const mj = muBuf[j]; ms += W_MU[j] * (mj < -3 ? -3 : mj > 3 ? 3 : mj); }
  b.muOut[i] = ms * s0;
  let vc = 0;
  vBuf[vc++] = 1; vBuf[vc++] = log(max(0.05, obs.pVarM[i])); vBuf[vc++] = b.logVh[i]; vBuf[vc++] = logVf;
  vBuf[vc++] = log(max(1e-10, ownOwn[i]) / max(1e-10, baseOwnV[i]));
  vBuf[vc++] = log(max(1e-10, tideOwn[i]) / max(1e-10, baseOwnV[i]));
  vBuf[vc++] = stress; vBuf[vc++] = logNextSeas;
  vBuf[vc++] = hpDrv5; vBuf[vc++] = hpDrv17; vBuf[vc++] = hpPr8; vBuf[vc++] = hpPr30; vBuf[vc++] = hpBr11;
  vBuf[vc++] = o.Shock4[i] - 1; vBuf[vc++] = o.Shock32[i] - 1; vBuf[vc++] = o.Bar5[i]; vBuf[vc++] = o.Bar45[i];
  vBuf[vc++] = barMed2; vBuf[vc++] = barMed6; vBuf[vc++] = barMed24; vBuf[vc++] = obs.pV[i]; vBuf[vc++] = lev12;
  vBuf[vc++] = o.Bar2[i]; vBuf[vc++] = o.Bar140[i]; vBuf[vc] = barDiff;
  let vs = 0;
  for (let j = 0; j < 25; j++) { const vj = vBuf[j]; vs += W_VAR[j] * (vj < -4 ? -4 : vj > 4 ? 4 : vj); }
  b.varOut[i] = exp(vs < -2.1 ? -2.1 : vs > 2.5 ? 2.5 : vs) * baseOwnV[i];
}

function fitIrlsFactor(ret, beta, va, mktBase, okBar) {
  let fm = 0;
  const invMkt = 1 / max(1e-10, mktBase);
  for (let it = 0; it < 3; it++) {
    let num = 0, den = invMkt;
    for (let i = 0; i < M; i++) {
      const rOk = okBar ? ret[i] : 0, e = rOk - beta[i] * fm, vai = max(1e-10, va[i]), y = e / sqrt(vai);
      const inv = (i === 2 || i === 5 ? 0.75 : 1) / vai, w = it === 0 ? inv : (inv * 7) / (6 + y * y);
      num += w * beta[i] * rOk;
      den += w * beta[i] * beta[i];
    }
    fm = num / den;
  }
  return fm;
}

function makeBufs() {
  const keys = [
    'prevC', 'prevCDep', 'prevTideOwn', 'vh', 'lagShock', 'tmpSort', 'zeros',
    'lo', 'lh', 'll', 'lc', 'oDep', 'cDep', 'depStep', 'depSq', 'gaps', 'ret',
    'rg', 'barV', 'brRaw', 'clvI', 'baseSd', 'beta', 'rawBarLog', 'va', 'pos', 'widthBuf',
    'barLogI', 'vpBuf', 'brNorm', 'score', 'tailRaw', 'logVh', 'shockI', 'srI',
    'nearI', 'sgnI', 'bndI', 'sqzI', 'drv', 'pr', 'calmI', 'varRelI', 'robI',
    'dNorm', 'dsProd', 'lsProd', 'dlProd', 'pSumArr', 'sCurrArr', 'sAggArr', 'muOut', 'varOut',
  ];
  const b = {};
  for (const key of keys) b[key] = new Float64Array(M);
  b.prevTideOwn.fill(1e-5);
  b.vh.fill(1);
  b.lagShock.fill(1);
  b.fFeat = new Float64Array(14);
  return b;
}

export function createFeatState() {
  const obsFilter = createObsFilter(), { out: o, runRange } = createEmaBank(), b = makeBufs();
  const emaSrcs = [
    b.shockI, b.shockI, b.shockI, b.depSq, b.dNorm, b.dNorm, b.dNorm, b.dNorm, b.dNorm, null, null, null,
    b.drv, b.drv, b.drv, b.drv, b.pr, b.pr, b.pr, b.logVh, b.logVh, b.logVh, b.brNorm, b.brNorm,
    b.score, b.score, b.score, b.tailRaw, b.pos, b.robI, b.robI, b.robI, b.pos, b.sgnI, b.bndI,
    b.sqzI, b.sqzI, b.varRelI, b.varRelI, b.calmI, b.calmI, b.calmI, b.srI, b.nearI,
    b.barLogI, b.barLogI, b.barLogI, b.barLogI, b.clvI, b.clvI, b.dsProd, b.lsProd, b.dlProd,
  ];
  const eMag44 = makeScalarEma(44), eDv24 = makeScalarEma(24), eDv168 = makeScalarEma(168), eFm18 = makeScalarEma(18);
  const eLev4 = makeScalarEma(4), eLev12 = makeScalarEma(12), eLev36 = makeScalarEma(36);
  const eBarMed2 = makeScalarEma(2), eBarMed6 = makeScalarEma(6), eBarMed24 = makeScalarEma(24);
  const eBarMed48 = makeScalarEma(48), eBarMed200 = makeScalarEma(200);
  let vf = 1, stress = 0, prevFilled = false, prevTideMkt = 0.49 / 8760, k = 0;

  function readBars(hour) {
    let anyFilled = false, depMean = 0, depSqMean = 0;
    for (let i = 0; i < M; i++) {
      const bar = hour.bars[SYMBOLS[i]];
      b.lo[i] = log(bar.o); b.lh[i] = log(bar.h); b.ll[i] = log(bar.l); b.lc[i] = log(bar.c);
      b.oDep[i] = log(bar.o_depth[0]); b.cDep[i] = log(bar.c_depth[0]);
      b.depStep[i] = b.cDep[i] - b.oDep[i]; b.depSq[i] = b.depStep[i] * b.depStep[i];
      depMean += b.depStep[i]; depSqMean += b.depSq[i];
      if (bar.filled) anyFilled = true;
      b.gaps[i] = k > 0 ? b.oDep[i] - b.prevCDep[i] : 0;
      b.ret[i] = k > 0 ? b.lc[i] - b.prevC[i] : 0;
      const dhl = b.lh[i] - b.ll[i], dco = b.lc[i] - b.lo[i];
      b.rg[i] = max(1e-11, 0.5 * dhl * dhl - 0.386294 * dco * dco);
      const rs = (b.lh[i] - b.lc[i]) * (b.lh[i] - b.lo[i]) + (b.ll[i] - b.lc[i]) * (b.ll[i] - b.lo[i]);
      const br = k > 0 ? b.lo[i] - b.prevC[i] - b.ret[i] / 12 : 0;
      b.barV[i] = max(1e-9, ((4 * rs) / RANGE_MEAN + (br * br) / FIRST_STEP_V) / 5);
      b.brRaw[i] = (br * br) / FIRST_STEP_V;
      b.clvI[i] = !bar.filled && dhl > 1e-9 ? (2 * b.lc[i] - b.lh[i] - b.ll[i]) / dhl : 0;
    }
    depMean /= M;
    let depMad = 0;
    for (let i = 0; i < M; i++) depMad += abs(b.depStep[i] - depMean);
    return { anyFilled, depSqMean: depSqMean / M, dvSelf: eDv24(depMad / M) - eDv168(depMad / M) };
  }

  function stepChannels(okBar, mktBase, lvl2, baseOwnV, fm) {
    const mv = mktBase * lvl2 * vf, sqrtLvl2 = sqrt(lvl2);
    let brMean = 0;
    for (let i = 0; i < M; i++) {
      const rOk = okBar ? b.ret[i] : 0, e = rOk - b.beta[i] * fm, b2 = b.beta[i] * b.beta[i];
      b.pos[i] = e / b.baseSd[i];
      const ownv = baseOwnV[i] * lvl2 * b.vh[i], vv = ownv + b2 * mv, rg = b.rg[i], baseTot = baseOwnV[i] + mktBase * b2;
      b.widthBuf[i] = log((rg + 0.15 * b.brRaw[i] + 0.02 * vv) / vv);
      b.barLogI[i] = clip(log(rg / max(1e-10, baseTot)), -4, 3);
      b.vpBuf[i] = clip(log((e * e + 0.15 * ownv) / ownv), -2.3, 3.5);
      b.brNorm[i] = log((b.brRaw[i] + 0.1 * vv) / vv);
      brMean += b.brNorm[i];
      const svh = sqrt(lvl2 * b.vh[i]), rStd = b.pos[i] / svh;
      b.score[i] = rStd / svh / (1 + (rStd * rStd) / 5);
      b.tailRaw[i] = snip(rStd, 1.1);
      b.logVh[i] = log(max(0.05, b.vh[i]));
      b.shockI[i] = min(12, b.pos[i] * b.pos[i]);
      const rr = sqrt(baseTot * (0.32 + (0.68 * (b.va[i] + mktBase * b2)) / baseTot));
      const brStd = k > 0 ? (b.lo[i] - b.prevC[i] - rOk / 12) / max(1e-6, rr) : 0;
      b.srI[i] = clip(log(0.05 + b.shockI[i]), -3, 2);
      b.nearI[i] = clip(log(0.05 + min(7, brStd * brStd * 13)), -3, 2);
      b.sgnI[i] = sign(b.pos[i]);
      b.bndI[i] = snip(b.pos[i], 0.7);
      b.sqzI[i] = b.pos[i] / (1 + 3 * b.pos[i] * b.pos[i]);
      const ref = snip(b.pos[i] / sqrtLvl2, 4.5);
      b.vh[i] = max(0.08, 1 + 0.87 * (b.vh[i] - 1) + 0.075 * (ref * ref - 1));
    }
    const fRef = snip(fm / sqrt(mktBase * lvl2), 4.4);
    vf = max(0.08, 1 + 0.854 * (vf - 1) + 0.102 * (fRef * fRef - 1));
    const wMed = med8(b.widthBuf, b.tmpSort), vpMed = med8(b.vpBuf, b.tmpSort), barMed = med8(b.barLogI, b.tmpSort);
    brMean /= M;
    for (let i = 0; i < M; i++) {
      b.drv[i] = snip(b.widthBuf[i] - wMed, 2.5);
      b.pr[i] = b.vpBuf[i] - vpMed;
      b.brNorm[i] -= brMean;
      const wf = b.barLogI[i] - barMed;
      b.calmI[i] = -wf;
      b.varRelI[i] = wf - log(0.45 + 0.55 * b.lagShock[i]);
      b.robI[i] = b.pos[i] / (0.35 + 0.35 * b.lagShock[i] + 0.3 * clip(exp(wf), 0.18, 4) + 0.25 * b.pos[i] * b.pos[i]);
    }
  }

  function updateEmas(obs, ownDrift, tideDrift, currDrift) {
    emaSrcs[9] = obs.dLevel; emaSrcs[10] = obs.dLevel; emaSrcs[11] = obs.dLevel;
    runRange(0, 4, emaSrcs);
    b.lagShock.set(o.Shock15);
    for (let i = 0; i < M; i++) b.dNorm[i] = b.depStep[i] / max(0.009, sqrt(o.DepSq122[i]));
    runRange(4, 50, emaSrcs);
    let aggSq = 0, pSumMean = 0, sCurrMean = 0, sAggMean = 0;
    for (let i = 0; i < M; i++) {
      const s0 = b.baseSd[i], agg = (0.5 * (ownDrift[i] + tideDrift[i])) / s0;
      b.sAggArr[i] = agg; sAggMean += agg / M;
      b.sCurrArr[i] = currDrift[i] / s0; sCurrMean += b.sCurrArr[i] / M;
      b.pSumArr[i] = obs.pDep[i] + obs.pHid[i] + obs.pVol[i]; pSumMean += b.pSumArr[i] / M;
      aggSq += agg * agg;
      const depth = 0.75 * o.D39[i], lat = -0.35 * (o.Drv5[i] - o.Drv140[i]) - 0.25 * (o.Pr8[i] - o.Pr140[i]);
      b.dsProd[i] = depth * o.Sc18[i]; b.lsProd[i] = lat * o.Sc18[i]; b.dlProd[i] = depth * lat;
    }
    const gMag = tanh((eMag44(aggSq / M) - 0.042) * 22);
    runRange(50, 53, emaSrcs);
    return { gMag, pSumMean, sCurrMean, sAggMean };
  }

  const outObj = { mu: b.muOut, varP: b.varOut, mktP: 0, beta: b.beta, pairLink: 0.45 };

  function step(hour, tide, own, currents) {
    const { anyFilled, depSqMean, dvSelf } = readBars(hour);
    if (k > 0) {
      const jmp = med8(b.gaps, b.tmpSort);
      let agree = 0;
      for (let i = 0; i < M; i++) if (abs(b.gaps[i] - jmp) < 0.002) agree++;
      if (abs(jmp) > 0.1 && agree >= 6) stress = jmp < 0 ? 1 : 0;
    }
    const hod = ((floor(hour.t / 3600000) % 24) + 24) % 24;
    const ang = (hod * PI) / 12, season = exp(-0.24 * cos(ang) - 0.18 * sin(ang));
    const lvl = season * (1 + 2.05 * stress), lvl2 = season * (1 + 2.15 * stress);
    const ownDrift = own ? own.drift : b.zeros, ownNext = own ? own.nextDrift : b.zeros;
    const ownOwn = own ? own.own : tide.own, ownMkt = own ? own.market : tide.market, ownBeta = own ? own.beta : tide.betas;
    const baseOwnV = currents.level.own, mktBase = max(1e-10, 0.5 * tide.market + (0.5 * ownMkt) / (1 + 1.5 * stress));
    for (let i = 0; i < M; i++) {
      b.baseSd[i] = sqrt(max(1e-10, baseOwnV[i]));
      b.beta[i] = 0.75 * ownBeta[i] + 0.25 * tide.betas[i];
      const baseTot = baseOwnV[i] + mktBase * b.beta[i] * b.beta[i];
      b.rawBarLog[i] = clip(log(max(1e-10, b.barV[i]) / max(1e-10, baseTot)) + 0.2, -4, 4);
      b.va[i] = 0.55 * (k > 0 ? b.prevTideOwn[i] : baseOwnV[i]) + 0.45 * baseOwnV[i];
    }
    const rawMed = med8(b.rawBarLog, b.tmpSort), barMed2 = eBarMed2(rawMed), barMed6 = eBarMed6(rawMed);
    const barMed24 = eBarMed24(rawMed), barMed48 = eBarMed48(rawMed), barMed200 = eBarMed200(rawMed);
    const barDiff = barMed48 - barMed200, phaseTrend = tanh(barDiff * 3);
    const vm = 0.6 * prevTideMkt + 0.4 * lvl * mktBase;
    prevTideMkt = tide.market;
    const okBar = !anyFilled && !prevFilled, needOut = Boolean(own);
    const obs = obsFilter.step(k, b.ret, b.depStep, depSqMean, b.barV, baseOwnV, b.baseSd, b.beta, lvl, vm, okBar, b.tmpSort, needOut);
    const fm = fitIrlsFactor(b.ret, b.beta, b.va, mktBase, okBar), fmNorm = fm / sqrt(mktBase), fmSq = min(15, fmNorm * fmNorm);
    const fmEma = eFm18(fmNorm), lev4 = log(max(0.15, eLev4(fmSq))), lev12 = log(max(0.15, eLev12(fmSq))), lev36 = log(max(0.15, eLev36(fmSq)));
    stepChannels(okBar, mktBase, lvl2, baseOwnV, fm);
    const { gMag, pSumMean, sCurrMean, sAggMean } = updateEmas(obs, ownDrift, tide.drift, currents.drift);
    if (needOut) {
      const logVf = log(max(0.05, vf)), nextAng = (((hod + 1) % 24) * PI) / 12, logNextSeas = -0.24 * cos(nextAng) - 0.18 * sin(nextAng);
      const ff = b.fFeat;
      ff[0] = 1; ff[1] = snip(logVf, 4); ff[2] = stress; ff[3] = snip(logNextSeas, 2);
      ff[4] = snip(log(max(1e-10, ownMkt) / mktBase), 3); ff[5] = snip(log(max(1e-10, tide.market) / mktBase), 3);
      ff[6] = snip(barMed2, 3); ff[7] = snip(barMed6, 3); ff[8] = snip(barMed24, 3);
      ff[9] = snip(lev4, 3); ff[10] = snip(lev12, 3); ff[11] = snip(lev36, 3);
      ff[12] = snip(barMed48, 3); ff[13] = snip(barMed200, 3);
      let fs = 0;
      for (let j = 0; j < 14; j++) fs += W_F[j] * ff[j];
      outObj.mktP = exp(max(-2.2, min(2.6, fs))) * mktBase;
      const ctx = {
        obs, o, ownDrift, ownNext, ownOwn, tideDrift: tide.drift, tideOwn: tide.own, baseOwnV, stress, gMag, dvSelf,
        pathDep: log(obs.depthSd / 0.033), fmEma, logVf, logNextSeas, barMed2, barMed6, barMed24, barDiff, phaseTrend, lev12,
        pSumMean, sCurrMean, sAggMean,
      };
      for (let i = 0; i < M; i++) scoreSymbol(i, ctx, b);
      outObj.pairLink = obs.pairLink;
    }
    b.prevC.set(b.lc); b.prevCDep.set(b.cDep); b.prevTideOwn.set(tide.own); prevFilled = anyFilled; k++;
    return outObj;
  }
  return { step };
}
