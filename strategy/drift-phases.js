// Posterior of the eight slow drifts given every closed hour. A drift scales with the symbol's own volatility and fades over
// months; a path has either none at all or all of one strength, on a short grid. A hidden regime turns the drifts up and
// down for days to weeks: the drifts and the course of the regime are estimated together. The phases weight the hours in
// the posterior of the drifts, the drifts and the width of the bars say how well each stretch of hours fits either phase,
// until both agree.
import { JITOSOL, SOL } from './pair.js';
import { turned } from './trend-level.js';
import { SYMBOLS } from './universe.js';

const { exp, log, max, sqrt } = Math;
const M = SYMBOLS.length;
const PACK = (M * (M + 1)) / 2; // a symmetric matrix, lower triangle row by row
const YEAR = 8760;
const NU = 8; // degrees of freedom of the shocks
const INFORMATION = (NU + 1) / (NU + 3); // of one unit-scale Student shock about its location
const MARKET_INFORMATION = 0.9;
const NO_DRIFT = 0.32; // share of paths without any drift
// Annual drift per unit of own annual volatility, and its prior share.
const STRENGTHS = [[3, 0.12], [4.2, 0.29], [5.8, 0.25], [8, 0.08], [11, 0.01]];
const IN_STRESS = 0.2; // what is left of a drift while the market is stressed
const WEAK = 0.65; // strength in the two phases outside stress, around an average of one
const STRONG = 1.35;
const BLOCK = 6; // hours read as one
const TURNED = Array.from({ length: BLOCK + 1 }, (_, hours) => turned(hours));
const ROUNDS = 4;
const LASTING = 0.75; // share of the present phase's excess that the coming days keep on average
const FADING = 0.0005; // per hour: what an old hour still says about the drift of today
const FAST_FADING = 0.009; // the same, read with a memory of days rather than months
const FAST_SHARE = 0.34; // share of the fast reading in the drift handed on

// Reads one hour: the score of the drifts and their information. The market move is taken out with its own uncertainty,
// Student weights tame the tails. JITOSOL is read as its move beyond k * SOL, whose shock is its own; score and information
// are then carried back to both drifts.
function readHour({ r, iv, mv, beta }, t, link, { unit, y, v, b, w, g, p, score, info }) {
  const row = t * M, k = link * sqrt(iv[row + JITOSOL] / iv[row + SOL]);
  for (let i = 0; i < M; i++) { y[i] = r[row + i]; v[i] = iv[row + i]; b[i] = beta[i]; w[i] = 1; }
  y[JITOSOL] -= k * y[SOL];
  b[JITOSOL] -= k * b[SOL];
  v[JITOSOL] *= 1 - link * link;
  for (let round = 0; round < 3; round++) {
    let num = 0, den = 1 / mv[t];
    for (let i = 0; i < M; i++) { const s = w[i] * b[i] / v[i]; num += s * y[i]; den += s * b[i]; }
    for (let i = 0; i < M; i++) {
      const e = y[i] - b[i] * num / den;
      w[i] = (NU + 1) / (NU + e * e / v[i]);
      g[i] = w[i] * e / v[i];
    }
  }
  let den = MARKET_INFORMATION / mv[t];
  for (let i = 0; i < M; i++) { p[i] = INFORMATION * b[i] / v[i]; den += p[i] * b[i]; }
  g[SOL] -= k * g[JITOSOL];
  p[SOL] -= k * p[JITOSOL];
  const j = INFORMATION / v[JITOSOL];
  for (let i = 0, c = 0; i < M; i++) {
    score[i] = unit[i] * g[i];
    for (let l = 0; l <= i; l++, c++) info[c] = -unit[i] * unit[l] * p[i] * p[l] / den;
    info[c - 1] += unit[i] * unit[i] * (INFORMATION / v[i] + (i === SOL ? k * k * j : 0));
    if (i === SOL) info[c - 1 - SOL + JITOSOL] -= unit[JITOSOL] * unit[SOL] * k * j;
  }
}

// Scores and information of the drifts and the bars' log odds of a trend, summed over blocks inside or outside stress: one
// reading of the hours for every fading rate, which only weights them.
function readBlocks(vol, link, fadings) {
  const { n, ok, stress, odds, own } = vol, starts = [];
  for (let t = 0; t < n; t++) {
    const from = starts[starts.length - 1];
    if (!t || stress[from] !== stress[t] || t - from === BLOCK) starts.push(t);
  }
  const count = starts.length, frame = starts.map((from, k) => ({ stressed: stress[from], hours: (starts[k + 1] ?? n) - from, odds: 0 }));
  const readings = fadings.map((fading) => ({ frame, fading, score: new Float64Array(count * M), info: new Float64Array(count * PACK) }));
  const vector = () => new Float64Array(M), unit = own.map((x) => sqrt(x / YEAR));
  const hour = { unit, y: vector(), v: vector(), b: vector(), w: vector(), g: vector(), p: vector(), score: vector(), info: new Float64Array(PACK) };
  for (let k = 0; k < count; k++) {
    for (let t = starts[k]; t < starts[k] + frame[k].hours; t++) {
      frame[k].odds += odds[t];
      if (!ok[t]) continue;
      readHour(vol, t, link, hour);
      for (const { fading, score, info } of readings) {
        const keep = exp(-fading * (n - 1 - t));
        for (let i = 0; i < M; i++) score[k * M + i] += keep * hour.score[i];
        for (let c = 0; c < PACK; c++) info[k * PACK + c] += keep * hour.info[c];
      }
    }
  }
  return readings;
}

// Inverse and log determinant of a positive matrix, through its Cholesky factor L and the inverse of L.
function invert(A) {
  const L = new Float64Array(M * M), R = new Float64Array(M * M), inverse = new Float64Array(M * M);
  let logDet = 0;
  for (let i = 0; i < M; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * M + j];
      for (let k = 0; k < j; k++) s -= L[i * M + k] * L[j * M + k];
      L[i * M + j] = i === j ? sqrt(s) : s / L[j * M + j];
    }
    logDet += 2 * log(L[i * M + i]);
    for (let j = 0; j <= i; j++) {
      let s = i === j ? 1 : 0;
      for (let k = j; k < i; k++) s -= L[i * M + k] * R[k * M + j];
      R[i * M + j] = s / L[i * M + i];
    }
  }
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) for (let k = max(i, j); k < M; k++) inverse[i * M + j] += R[k * M + i] * R[k * M + j];
  return { inverse, logDet };
}

// The drifts given the strength of every block: posterior mean, second moments and distance from the prior N(0, tau^2).
function solveDrifts({ frame, score, info }, strength, square, tau) {
  const A = new Float64Array(M * M), b = new Float64Array(M), mean = new Float64Array(M), moments = new Float64Array(PACK);
  for (let k = 0; k < frame.length; k++) {
    for (let i = 0; i < M; i++) b[i] += strength[k] * score[k * M + i];
    for (let c = 0; c < PACK; c++) moments[c] += square[k] * info[k * PACK + c];
  }
  for (let i = 0, c = 0; i < M; i++) for (let j = 0; j <= i; j++, c++) A[i * M + j] = moments[c] + (i === j ? 1 / (tau * tau) : 0);
  const { inverse, logDet } = invert(A);
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) mean[i] += inverse[i * M + j] * b[j];
  let distance = 0.5 * (M * log(tau * tau) + logDet - M);
  for (let i = 0, c = 0; i < M; i++) {
    for (let j = 0; j <= i; j++, c++) moments[c] = (inverse[i * M + j] + mean[i] * mean[j]) * (i === j ? 1 : 2);
    distance += 0.5 * moments[c - 1] / (tau * tau);
  }
  return { mean, moments, distance };
}

// Log likelihood of a block whose drifts have strength s.
const fitOf = (s, a, z) => s * a - 0.5 * s * s * z;

// Forward pass over the blocks: likelihood of either phase, its probability given the past, and the total.
function forward({ frame, score, info }, { mean, moments }) {
  const n = frame.length, weak = new Float64Array(n).fill(1), strong = weak.slice(), chance = new Float64Array(n).fill(0.5);
  let total = 0;
  for (let t = 0; t < n; t++) {
    const { stressed, hours, odds } = frame[t];
    let a = 0, z = 0;
    for (let i = 0; i < M; i++) a += mean[i] * score[t * M + i];
    for (let c = 0; c < PACK; c++) z += moments[c] * info[t * PACK + c];
    if (stressed) { total += fitOf(IN_STRESS, a, z); continue; }
    const low = fitOf(WEAK, a, z) - 0.5 * odds, high = fitOf(STRONG, a, z) + 0.5 * odds, top = max(low, high), s = TURNED[hours];
    weak[t] = exp(low - top);
    strong[t] = exp(high - top);
    const before = t && !frame[t - 1].stressed ? chance[t - 1] * (1 - s) + (1 - chance[t - 1]) * s : 0.5;
    const sum = before * strong[t] + (1 - before) * weak[t];
    chance[t] = before * strong[t] / sum;
    total += top + log(sum);
  }
  return { weak, strong, chance, total };
}

// Backward pass: mean strength and mean square of every block given the whole path.
function backward({ frame }, { weak, strong, chance }, strength, square) {
  let b0 = 1, b1 = 1;
  for (let t = frame.length - 1; t >= 0; t--) {
    if (frame[t].stressed) { b0 = b1 = 1; continue; }
    const p = chance[t] * b1 / (chance[t] * b1 + (1 - chance[t]) * b0);
    strength[t] = WEAK + p * (STRONG - WEAK);
    square[t] = WEAK * WEAK + p * (STRONG * STRONG - WEAK * WEAK);
    const s = TURNED[frame[t].hours], u0 = weak[t] * b0, u1 = strong[t] * b1, sum = u0 + u1;
    b0 = ((1 - s) * u0 + s * u1) / sum;
    b1 = ((1 - s) * u1 + s * u0) / sum;
  }
}

// Drifts and phases for one strength, with the log evidence of that strength and the phase of the last block.
function fitStrength(blocks, tau) {
  const last = blocks.frame.length - 1, strength = Float64Array.from(blocks.frame, (b) => (b.stressed ? IN_STRESS : 1)), square = strength.map((x) => x * x);
  let drifts = solveDrifts(blocks, strength, square, tau), pass = forward(blocks, drifts);
  for (let round = 1; round < ROUNDS; round++) {
    backward(blocks, pass, strength, square);
    drifts = solveDrifts(blocks, strength, square, tau);
    pass = forward(blocks, drifts);
  }
  const now = blocks.frame[last].stressed ? 1 : WEAK + pass.chance[last] * (STRONG - WEAK);
  return { mean: drifts.mean, evidence: pass.total - drifts.distance, ahead: 1 + LASTING * (now - 1) };
}

// The drift read at one fading rate.
function driftAt(vol, blocks) {
  const fits = STRENGTHS.map(([tau, share]) => ({ share, ...fitStrength(blocks, tau) }));
  // no drift at all: only the bars speak about the phases
  const none = forward(blocks, { mean: new Float64Array(M), moments: new Float64Array(PACK) }).total;
  const top = fits.reduce((best, f) => max(best, f.evidence), none), mu = new Float64Array(M);
  let all = NO_DRIFT * exp(none - top);
  for (const { share, mean, evidence, ahead } of fits) {
    const weight = share * exp(evidence - top);
    all += weight;
    for (let i = 0; i < M; i++) mu[i] += weight * ahead * mean[i];
  }
  return mu.map((x, i) => x * sqrt(vol.own[i] / YEAR) / all);
}

/** Expected log return per hour of every symbol over the coming days; link: correlation of JITOSOL's and SOL's own
 * shocks. The head's slow reading is kept, and a share of a fast reading is mixed in: an old hour says less about
 * today's drift than the head allows, so the drift is also read with a memory of days and the two are averaged. */
export function driftAhead(vol, link) {
  const [slow, fast] = readBlocks(vol, link, [FADING, FAST_FADING]).map((blocks) => driftAt(vol, blocks));
  return slow.map((x, i) => x + FAST_SHARE * (fast[i] - x));
}
