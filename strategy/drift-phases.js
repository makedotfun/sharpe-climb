import { scenarios } from './trend-change.js';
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
const NO_DRIFT = 0.25; // share of paths without any drift
// Annual drift per unit of own annual volatility, and its prior share.
const STRENGTHS = [[3, 0.12], [4.2, 0.29], [5.8, 0.25], [8, 0.08], [11, 0.01]];
const IN_STRESS = 0.2; // what is left of a drift while the market is stressed
const WEAK = 0.65; // strength in the two phases outside stress, around an average of one
const STRONG = 1.35;
const BLOCK = 6; // hours read as one
const ROUNDS = 6;
const LASTING = 0.75; // share of the present phase's excess that the coming days keep on average
const FADING = 0.0005; // per hour: what an old hour still says about the drift of today

// Adds one hour. The market move is taken out with its own uncertainty, Student weights tame the tails. JITOSOL is read as
// its move beyond k * SOL, whose shock is its own; score and information are then carried back to both drifts.
function addHour({ n, r, iv, mv, beta, own }, t, link, { score, info }, reliability) {
  const row = t * M, k = link * sqrt(iv[row + JITOSOL] / iv[row + SOL]), keep = exp(-FADING * (n - 1 - t));
  const y = r.slice(row, row + M), v = iv.slice(row, row + M), b = beta.slice(), w = new Float64Array(M).fill(1);
  y[JITOSOL] -= k * y[SOL];
  b[JITOSOL] -= k * b[SOL];
  v[JITOSOL] *= 1 - link * link;
  const g = new Float64Array(M), p = new Float64Array(M);
  for (let round = 0; round < 3; round++) {
    let num = 0, den = 1 / mv[t];
    for (let i = 0; i < M; i++) { num += w[i] * b[i] / v[i] * y[i]; den += w[i] * b[i] / v[i] * b[i]; }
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
  const unit = own.map((x) => sqrt(keep * x / YEAR)), j = INFORMATION / v[JITOSOL];
  for (let i = 0, c = 0; i < M; i++) {
    score[i] += sqrt(keep) * unit[i] * g[i] * reliability[row + i];
    for (let l = 0; l <= i; l++, c++) info[c] -= unit[i] * unit[l] * p[i] * p[l] / den;
    info[c - 1] += unit[i] * unit[i] * (INFORMATION / v[i] + (i === SOL ? k * k * j : 0));
    if (i === SOL) info[c - 1 - SOL + JITOSOL] -= unit[JITOSOL] * unit[SOL] * k * j;
  }
}

// Revisit older moves using only bars already closed at this decision. A move followed by
// unusually high variance is more likely to be a shock than persistent drift. Only the score
// is tempered, with a bounded adjustment so a single noisy hour cannot reverse its sign.
function driftReliability({ n, v, r, iv, mv, beta, ok }) {
  const weights = new Float64Array(n * M), excess = new Float64Array(M);
  for (let t = n - 1; t >= 0; t--) {
    const row = t * M;
    let projection = 0, precision = 1 / mv[t];
    for (let i = 0; i < M; i++) {
      const w = beta[i] / iv[row + i];
      projection += w * r[row + i];
      precision += w * beta[i];
    }
    for (let i = 0; i < M; i++) {
      const j = row + i;
      // Record before updating: the most recent bar always gets unit weight.
      weights[j] = 1 - 0.35 * Math.tanh(excess[i]);
      excess[i] *= 0.85;
      if (!ok[t]) continue;
      const common = beta[i] ** 2;
      const residual = r[j] - beta[i] * projection / precision;
      // Combine range and factor-adjusted return evidence in units of expected variance.
      const rangeRatio = 1.2 * v[j] / (iv[j] + common * mv[t]);
      const shockRatio = (residual ** 2 + common / precision) / iv[j] / 1.25;
      const surprise = 0.5 * (rangeRatio + shockRatio);
      excess[i] += Math.min(3, surprise) - 0.9;
    }
  }
  return weights;
}

// Scores and information of the drifts and the bars' log odds of a trend, summed over blocks inside or outside stress.
function readBlocks(vol, link) {
  const { n, ok, stress, odds } = vol, blocks = [];
  const reliability = driftReliability(vol);
  let block = null;
  for (let t = 0; t < n; t++) {
    if (!block || block.stressed !== stress[t] || block.hours === BLOCK) {
      block = { stressed: stress[t], hours: 0, odds: 0, score: new Float64Array(M), info: new Float64Array(PACK) };
      blocks.push(block);
    }
    block.hours++;
    block.odds += odds[t];
    if (ok[t]) addHour(vol, t, link, block, reliability);
  }
  return blocks;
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
function solveDrifts(blocks, strength, square, tau) {
  const A = new Float64Array(M * M), b = new Float64Array(M), mean = new Float64Array(M), moments = new Float64Array(PACK);
  blocks.forEach(({ score, info }, t) => {
    for (let i = 0, c = 0; i < M; i++) {
      b[i] += strength[t] * score[i];
      for (let j = 0; j <= i; j++, c++) A[i * M + j] += square[t] * info[c];
    }
  });
  for (let i = 0; i < M; i++) A[i * M + i] += 1 / (tau * tau);
  const { inverse, logDet } = invert(A);
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) mean[i] += inverse[i * M + j] * b[j];
  let distance = 0.5 * (M * log(tau * tau) + logDet - M);
  for (let i = 0, c = 0; i < M; i++) {
    for (let j = 0; j <= i; j++, c++) moments[c] = (inverse[i * M + j] + mean[i] * mean[j]) * (i === j ? 1 : 2);
    distance += 0.5 * moments[c - 1] / (tau * tau);
  }
  return { mean, moments, distance, inverse };
}

// Forward pass over the blocks: likelihood of either phase, its probability given the past, and the total.
function forward(blocks, { mean, moments }) {
  const n = blocks.length, weak = new Float64Array(n), strong = new Float64Array(n), chance = new Float64Array(n);
  let total = 0;
  blocks.forEach(({ score, info, stressed, hours, odds }, t) => {
    let a = 0, z = 0;
    for (let i = 0; i < M; i++) a += mean[i] * score[i];
    for (let c = 0; c < PACK; c++) z += moments[c] * info[c];
    const fit = (s) => s * a - 0.5 * s * s * z;
    weak[t] = strong[t] = 1;
    chance[t] = 0.5;
    if (stressed) { total += fit(IN_STRESS); return; }
    const low = fit(WEAK) - 0.5 * odds, high = fit(STRONG) + 0.5 * odds, top = max(low, high), s = turned(hours);
    weak[t] = exp(low - top);
    strong[t] = exp(high - top);
    const before = t && !blocks[t - 1].stressed ? chance[t - 1] * (1 - s) + (1 - chance[t - 1]) * s : 0.5;
    const sum = before * strong[t] + (1 - before) * weak[t];
    chance[t] = before * strong[t] / sum;
    total += top + log(sum);
  });
  return { weak, strong, chance, total };
}

// Backward pass: mean strength and mean square of every block given the whole path.
function backward(blocks, { weak, strong, chance }, strength, square) {
  let b0 = 1, b1 = 1;
  for (let t = blocks.length - 1; t >= 0; t--) {
    if (blocks[t].stressed) { b0 = b1 = 1; continue; }
    const p = chance[t] * b1 / (chance[t] * b1 + (1 - chance[t]) * b0);
    strength[t] = WEAK + p * (STRONG - WEAK);
    square[t] = WEAK * WEAK + p * (STRONG * STRONG - WEAK * WEAK);
    const s = turned(blocks[t].hours), u0 = weak[t] * b0, u1 = strong[t] * b1, sum = u0 + u1;
    b0 = ((1 - s) * u0 + s * u1) / sum;
    b1 = ((1 - s) * u1 + s * u0) / sum;
  }
}

// Drifts and phases for one strength, with the log evidence of that strength and the phase of the last block.
function fitStrength(blocks, tau) {
  const strength = Float64Array.from(blocks, (b) => (b.stressed ? IN_STRESS : 1)), square = strength.map((x) => x * x);
  let drifts = solveDrifts(blocks, strength, square, tau), pass = forward(blocks, drifts);
  for (let round = 1; round < ROUNDS; round++) {
    backward(blocks, pass, strength, square);
    drifts = solveDrifts(blocks, strength, square, tau);
    pass = forward(blocks, drifts);
  }
  const now = blocks[blocks.length - 1].stressed ? 1 : WEAK + pass.chance[blocks.length - 1] * (STRONG - WEAK);
  return { inverse:drifts.inverse,strength,square,tau,mean: drifts.mean, evidence: pass.total - drifts.distance, ahead: 1 + LASTING * (now - 1) };
}

/** Expected log return per hour of every symbol over the coming days; link: correlation of JITOSOL's and SOL's own shocks. */
export function driftAhead(vol, link, observe) {
  const blocks = readBlocks(vol, link), fits = STRENGTHS.map(([tau, share]) => ({ share, ...fitStrength(blocks, tau) }));
  // no drift at all: only the bars speak about the phases
  const none = forward(blocks, { mean: new Float64Array(M), moments: new Float64Array(PACK) }).total;
  observe(scenarios(blocks,fits,none,vol.own,NO_DRIFT));
  const top = fits.reduce((best, f) => max(best, f.evidence), none), mu = new Float64Array(M);
  let all = NO_DRIFT * exp(none - top);
  for (const { share, mean, evidence, ahead } of fits) {
    const weight = share * exp(evidence - top);
    all += weight;
    for (let i = 0; i < M; i++) mu[i] += weight * ahead * mean[i];
  }
  return mu.map((x, i) => x * sqrt(vol.own[i] / YEAR) / all);
}
