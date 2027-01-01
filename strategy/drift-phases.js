import { JITOSOL, SOL } from './pair.js';
import { turned } from './trend-level.js';
import { SYMBOLS } from './universe.js';

const { exp, log, max, sqrt } = Math;
const M = SYMBOLS.length;
const PACK = (M * (M + 1)) / 2;
const YEAR = 8760;
const NU = 8;
const INFORMATION = (NU + 1) / (NU + 3);
const MARKET_INFORMATION = 0.9;
const NO_DRIFT = 0.25;
const STRENGTHS = [[3, 0.12], [4.2, 0.29], [5.8, 0.25], [8, 0.08], [11, 0.01]];
const IN_STRESS = 0.2;
const WEAK = 0.65;
const STRONG = 1.35;
const BLOCK = 6;
const TURNED = Float64Array.from({ length: BLOCK + 1 }, (_, hours) => turned(hours));
const ROUNDS = 4;
const LASTING = 0.75;
const FADING = 0.0005;
const FAST_FADING = 0.009;
const FAST_SHARE = 0.34;
const MAX_T = 2048;
const EXP_SLOW = Float64Array.from({ length: MAX_T }, (_, d) => exp(-FADING * d));
const EXP_FAST = Float64Array.from({ length: MAX_T }, (_, d) => exp(-FAST_FADING * d));

const H_UNIT = new Float64Array(M), H_Y = new Float64Array(M), H_V = new Float64Array(M), H_B = new Float64Array(M);
const H_W = new Float64Array(M), H_G = new Float64Array(M), H_P = new Float64Array(M), H_SC = new Float64Array(M);
const H_INFO = new Float64Array(PACK);
const CHOL_A = new Float64Array(M * M), CHOL_L = new Float64Array(M * M), CHOL_R = new Float64Array(M * M), CHOL_INV = new Float64Array(M * M);
const SD_B = new Float64Array(M), SD_MEAN = new Float64Array(M), SD_MOM = new Float64Array(PACK);
const B0 = new Float64Array(M), MOM0 = new Float64Array(PACK);

let capB = 0, fStr, fHrs, fOdds, bStarts, scSlow, inSlow, scFast, inFast, fwdW, fwdS, fwdC, stBuf, sqBuf;
function ensureCap(n) {
  if (n <= capB) return;
  capB = n;
  fStr = new Uint8Array(n); fHrs = new Uint8Array(n); fOdds = new Float64Array(n); bStarts = new Int32Array(n);
  scSlow = new Float64Array(n * M); inSlow = new Float64Array(n * PACK);
  scFast = new Float64Array(n * M); inFast = new Float64Array(n * PACK);
  fwdW = new Float64Array(n); fwdS = new Float64Array(n); fwdC = new Float64Array(n);
  stBuf = new Float64Array(n); sqBuf = new Float64Array(n);
}

function readHour({ r, iv, mv, beta }, t, link) {
  const row = t * M, k = link * sqrt(iv[row + JITOSOL] / iv[row + SOL]);
  for (let i = 0; i < M; i++) { H_Y[i] = r[row + i]; H_V[i] = iv[row + i]; H_B[i] = beta[i]; H_W[i] = 1; }
  H_Y[JITOSOL] -= k * H_Y[SOL];
  H_B[JITOSOL] -= k * H_B[SOL];
  H_V[JITOSOL] *= 1 - link * link;
  const invMv = 1 / mv[t];
  for (let round = 0; round < 3; round++) {
    let num = 0, den = invMv;
    for (let i = 0; i < M; i++) { const s = (H_W[i] * H_B[i]) / H_V[i]; num += s * H_Y[i]; den += s * H_B[i]; }
    const f = num / den;
    for (let i = 0; i < M; i++) {
      const e = H_Y[i] - H_B[i] * f;
      H_W[i] = (NU + 1) / (NU + (e * e) / H_V[i]);
      H_G[i] = (H_W[i] * e) / H_V[i];
    }
  }
  let den = MARKET_INFORMATION * invMv;
  for (let i = 0; i < M; i++) { H_P[i] = (INFORMATION * H_B[i]) / H_V[i]; den += H_P[i] * H_B[i]; }
  H_G[SOL] -= k * H_G[JITOSOL];
  H_P[SOL] -= k * H_P[JITOSOL];
  const j = INFORMATION / H_V[JITOSOL];
  for (let i = 0, c = 0; i < M; i++) {
    const ui = H_UNIT[i];
    H_SC[i] = ui * H_G[i];
    for (let l = 0; l <= i; l++, c++) H_INFO[c] = (-ui * H_UNIT[l] * H_P[i] * H_P[l]) / den;
    H_INFO[c - 1] += ui * ui * (INFORMATION / H_V[i] + (i === SOL ? k * k * j : 0));
    if (i === SOL) H_INFO[c - 1 - SOL + JITOSOL] -= H_UNIT[JITOSOL] * H_UNIT[SOL] * k * j;
  }
}

function readBlocks(vol, link) {
  const { n, ok, stress, odds, own } = vol;
  let count = 0, lastStart = 0;
  for (let t = 0; t < n; t++) {
    if (!t || stress[lastStart] !== stress[t] || t - lastStart === BLOCK) { lastStart = t; count++; }
  }
  ensureCap(count);
  let idx = 0;
  for (let t = 0; t < n; t++) {
    if (!t || stress[bStarts[idx - 1]] !== stress[t] || t - bStarts[idx - 1] === BLOCK) bStarts[idx++] = t;
  }
  for (let k = 0; k < count; k++) {
    const from = bStarts[k], to = k + 1 < count ? bStarts[k + 1] : n;
    fStr[k] = stress[from]; fHrs[k] = to - from; fOdds[k] = 0;
  }
  scSlow.fill(0, 0, count * M); inSlow.fill(0, 0, count * PACK);
  scFast.fill(0, 0, count * M); inFast.fill(0, 0, count * PACK);
  for (let i = 0; i < M; i++) H_UNIT[i] = sqrt(own[i] / YEAR);
  for (let k = 0; k < count; k++) {
    const from = bStarts[k], end = from + fHrs[k], km = k * M, kp = k * PACK;
    let od = 0;
    for (let t = from; t < end; t++) {
      od += odds[t];
      if (!ok[t]) continue;
      readHour(vol, t, link);
      const age = n - 1 - t, ks = age < MAX_T ? EXP_SLOW[age] : exp(-FADING * age), kf = age < MAX_T ? EXP_FAST[age] : exp(-FAST_FADING * age);
      for (let i = 0; i < M; i++) { scSlow[km + i] += ks * H_SC[i]; scFast[km + i] += kf * H_SC[i]; }
      for (let c = 0; c < PACK; c += 4) {
        inSlow[kp + c] += ks * H_INFO[c]; inFast[kp + c] += kf * H_INFO[c];
        inSlow[kp + c + 1] += ks * H_INFO[c + 1]; inFast[kp + c + 1] += kf * H_INFO[c + 1];
        inSlow[kp + c + 2] += ks * H_INFO[c + 2]; inFast[kp + c + 2] += kf * H_INFO[c + 2];
        inSlow[kp + c + 3] += ks * H_INFO[c + 3]; inFast[kp + c + 3] += kf * H_INFO[c + 3];
      }
    }
    fOdds[k] = od;
  }
  return count;
}

function invertA() {
  let logDet = 0;
  for (let i = 0; i < M; i++) {
    const im = i * M;
    for (let j = 0; j <= i; j++) {
      let s = CHOL_A[im + j];
      const jm = j * M;
      for (let k = 0; k < j; k++) s -= CHOL_L[im + k] * CHOL_L[jm + k];
      CHOL_L[im + j] = i === j ? sqrt(s) : s / CHOL_L[jm + j];
    }
    const diag = CHOL_L[im + i];
    logDet += 2 * log(diag);
    for (let j = 0; j <= i; j++) {
      let s = i === j ? 1 : 0;
      for (let k = j; k < i; k++) s -= CHOL_L[im + k] * CHOL_R[k * M + j];
      CHOL_R[im + j] = s / diag;
    }
  }
  for (let i = 0; i < M; i++) {
    const im = i * M;
    for (let j = 0; j < M; j++) {
      let s = 0;
      for (let k = max(i, j); k < M; k++) s += CHOL_R[k * M + i] * CHOL_R[k * M + j];
      CHOL_INV[im + j] = s;
    }
  }
  return logDet;
}

function accumDrifts(count, score, info, bOut, momOut) {
  bOut.fill(0); momOut.fill(0);
  for (let k = 0; k < count; k++) {
    const sk = stBuf[k], qk = sqBuf[k], km = k * M, kp = k * PACK;
    for (let i = 0; i < M; i++) bOut[i] += sk * score[km + i];
    for (let c = 0; c < PACK; c += 4) {
      momOut[c] += qk * info[kp + c];
      momOut[c + 1] += qk * info[kp + c + 1];
      momOut[c + 2] += qk * info[kp + c + 2];
      momOut[c + 3] += qk * info[kp + c + 3];
    }
  }
}

function solveFromAccum(bVec, momVec, tau) {
  const t2 = tau * tau, invT2 = 1 / t2;
  for (let i = 0, c = 0; i < M; i++) for (let j = 0; j <= i; j++, c++) CHOL_A[i * M + j] = momVec[c] + (i === j ? invT2 : 0);
  const logDet = invertA();
  for (let i = 0; i < M; i++) {
    let s = 0;
    const im = i * M;
    for (let j = 0; j < M; j++) s += CHOL_INV[im + j] * bVec[j];
    SD_MEAN[i] = s;
  }
  let distance = 0.5 * (M * log(t2) + logDet - M);
  for (let i = 0, c = 0; i < M; i++) {
    const im = i * M, mi = SD_MEAN[i];
    for (let j = 0; j <= i; j++, c++) SD_MOM[c] = (CHOL_INV[im + j] + mi * SD_MEAN[j]) * (i === j ? 1 : 2);
    distance += 0.5 * SD_MOM[c - 1] * invT2;
  }
  return distance;
}

const fitOf = (s, a, z) => s * a - 0.5 * s * s * z;

function forward(count, score, info, mean, moments) {
  let total = 0;
  for (let t = 0; t < count; t++) {
    fwdW[t] = 1; fwdS[t] = 1; fwdC[t] = 0.5;
    const tm = t * M, tp = t * PACK;
    let a = 0, z = 0;
    for (let i = 0; i < M; i++) a += mean[i] * score[tm + i];
    for (let c = 0; c < PACK; c += 4) {
      z += moments[c] * info[tp + c];
      z += moments[c + 1] * info[tp + c + 1];
      z += moments[c + 2] * info[tp + c + 2];
      z += moments[c + 3] * info[tp + c + 3];
    }
    if (fStr[t]) { total += fitOf(IN_STRESS, a, z); continue; }
    const low = fitOf(WEAK, a, z) - 0.5 * fOdds[t], high = fitOf(STRONG, a, z) + 0.5 * fOdds[t], top = max(low, high), s = TURNED[fHrs[t]];
    const wt = low >= high ? 1 : exp(low - top), st = high >= low ? 1 : exp(high - top);
    fwdW[t] = wt; fwdS[t] = st;
    const before = t && !fStr[t - 1] ? fwdC[t - 1] * (1 - s) + (1 - fwdC[t - 1]) * s : 0.5;
    const sum = before * st + (1 - before) * wt;
    fwdC[t] = (before * st) / sum;
    total += top + log(sum);
  }
  return total;
}

function forwardZero(count) {
  let total = 0, prevC = 0.5;
  for (let t = 0; t < count; t++) {
    if (fStr[t]) { prevC = 0.5; continue; }
    const h = 0.5 * fOdds[t], low = -h, high = h, top = max(low, high), s = TURNED[fHrs[t]];
    const wt = low >= high ? 1 : exp(low - top), st = high >= low ? 1 : exp(high - top);
    const before = t && !fStr[t - 1] ? prevC * (1 - s) + (1 - prevC) * s : 0.5;
    const sum = before * st + (1 - before) * wt;
    prevC = (before * st) / sum;
    total += top + log(sum);
  }
  return total;
}

function backward(count) {
  let b0 = 1, b1 = 1;
  for (let t = count - 1; t >= 0; t--) {
    if (fStr[t]) { b0 = b1 = 1; continue; }
    const ct = fwdC[t], p = (ct * b1) / (ct * b1 + (1 - ct) * b0);
    stBuf[t] = WEAK + p * (STRONG - WEAK);
    sqBuf[t] = WEAK * WEAK + p * (STRONG * STRONG - WEAK * WEAK);
    const s = TURNED[fHrs[t]], u0 = fwdW[t] * b0, u1 = fwdS[t] * b1, sum = u0 + u1;
    b0 = ((1 - s) * u0 + s * u1) / sum;
    b1 = ((1 - s) * u1 + s * u0) / sum;
  }
}

function fitStrength(count, score, info, tau) {
  let dist = solveFromAccum(B0, MOM0, tau), tot = forward(count, score, info, SD_MEAN, SD_MOM);
  for (let round = 1; round < ROUNDS; round++) {
    backward(count);
    accumDrifts(count, score, info, SD_B, SD_MOM);
    dist = solveFromAccum(SD_B, SD_MOM, tau);
    tot = forward(count, score, info, SD_MEAN, SD_MOM);
  }
  const last = count - 1, now = fStr[last] ? 1 : WEAK + fwdC[last] * (STRONG - WEAK);
  return { mean: Float64Array.from(SD_MEAN), evidence: tot - dist, ahead: 1 + LASTING * (now - 1) };
}

function driftAt(vol, count, score, info) {
  for (let k = 0; k < count; k++) { const s = fStr[k] ? IN_STRESS : 1; stBuf[k] = s; sqBuf[k] = s * s; }
  accumDrifts(count, score, info, B0, MOM0);
  const fits = STRENGTHS.map(([tau, share]) => ({ share, ...fitStrength(count, score, info, tau) }));
  const none = forwardZero(count);
  let top = none;
  for (let k = 0; k < fits.length; k++) if (fits[k].evidence > top) top = fits[k].evidence;
  const mu = new Float64Array(M);
  let all = NO_DRIFT * exp(none - top);
  for (let k = 0; k < fits.length; k++) {
    const { share, mean, evidence, ahead } = fits[k], weight = share * exp(evidence - top), wa = weight * ahead;
    all += weight;
    for (let i = 0; i < M; i++) mu[i] += wa * mean[i];
  }
  for (let i = 0; i < M; i++) mu[i] = (mu[i] * sqrt(vol.own[i] / YEAR)) / all;
  return mu;
}

export function driftAhead(vol, link) {
  const count = readBlocks(vol, link);
  const slow = driftAt(vol, count, scSlow, inSlow);
  const fast = driftAt(vol, count, scFast, inFast);
  for (let i = 0; i < M; i++) slow[i] += FAST_SHARE * (fast[i] - slow[i]);
  return slow;
}
