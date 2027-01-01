// Causal orthogonal two-process Bayesian drift, HAR range variance multiplier, and 72h pure LP liquidity inflow.
import { JITOSOL, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt, LN2 } = Math;
const M = SYMBOLS.length;
const HOUR = 1 / 8760;
const BETA_PRIOR = [0.54, 1.50, 0.78, 1.20, 1.25, 0.80, 0.63, 1.22];
const VOL_PRIOR = [0.39, 0.61, 0.28, 0.61, 0.66, 0.27, 0.33, 0.50];
const USUAL_VAR = VOL_PRIOR.map((x) => x * x * HOUR);
const MKT_INIT = 0.68 * 0.68 * HOUR;
const KEEP_U = exp(-1 / 42);
const FRESH_U = 1 - KEEP_U * KEEP_U;
const SLACK = 1 - KEEP_U;
const KEEP_V = exp(-1 / 18);
const KALMAN_V = 0.154;
const SWELL = 1.15;
const NU = 4;
const LP_WIN = 72;
const LP_RING = LP_WIN + 1;
const U_STRENGTHS = [0.04, 0.14, 0.24, 0.34];
const U_DEPTH_SHARES = [0.15, 0.45, 0.75];
const V_STRENGTHS = [0.0, 0.03, 0.07, 0.12];

const clip = (x, c) => max(-c, min(c, x));

function makeUModels() {
  return U_STRENGTHS.flatMap((s) => U_DEPTH_SHARES.map((d) => {
    const hidden = 1 - d * d;
    return { s, d, hidden, score: 0, state: new Float64Array(M), doubt: new Float64Array(M).fill(hidden) };
  }));
}

function barGkRs(bar) {
  const lh = log(max(1e-12, bar.h)), ll = log(max(1e-12, bar.l));
  const lo = log(max(1e-12, bar.o)), lc = log(max(1e-12, bar.c));
  const hl = lh - ll, co = lc - lo;
  const gk = max(2e-7, 0.5 * hl * hl - (2 * LN2 - 1) * co * co);
  const rs = max(2e-7, (lh - lc) * (lh - lo) + (ll - lc) * (ll - lo));
  return 0.5 * gk + 0.5 * rs;
}

/** Creates causal state returning orthogonal driftU/driftV, lag-0 residual z1, HAR multiplier harRel, and LP inflow lp72. */
export function createDualHar() {
  const uModels = makeUModels();
  const vModels = V_STRENGTHS.map((b) => ({ b, score: 0 }));

  const dBegin = new Float64Array(M), dInner = new Float64Array(M), dLast = new Float64Array(M);
  const deep = new Float64Array(M), dFlow = new Float64Array(M);
  let dHrs = 0, jolts = 0, dRoam = 0.0196 * 40;

  const calmMid = Float64Array.from(VOL_PRIOR, (x) => log(x / sqrt(8760)));
  const vState = new Float64Array(M);
  let calmHrs = 24;

  const beta = Float64Array.from(BETA_PRIOR);
  const usual = Float64Array.from(USUAL_VAR);
  const calmed = Float64Array.from(USUAL_VAR);
  const awake = new Float64Array(M).fill(1);
  const cross = Float64Array.from(BETA_PRIOR, (b) => b * MKT_INIT);
  const past = new Float64Array(M), units = new Float64Array(M), left = new Float64Array(M);
  let lastClose = null, mktVar = MKT_INIT, stir = 1, hours = 0;
  let market = MKT_INIT;

  const gk6 = new Float64Array(M), gk24 = new Float64Array(M), gk120 = new Float64Array(M);
  const prevC = new Float64Array(M);
  const cdRing = Array.from({ length: M }, () => new Float64Array(LP_RING));
  const lpRing = Array.from({ length: M }, () => new Float64Array(LP_RING));
  let seenBars = 0;

  const driftU = new Float64Array(M), driftV = new Float64Array(M), own1h = Float64Array.from(USUAL_VAR);
  const z1 = new Float64Array(M), harRel = new Float64Array(M).fill(1), lp72 = new Float64Array(M);

  function updateDepth(bars) {
    if (dHrs > 0) {
      const gs = bars.map((b, i) => log(max(1, b.o_depth[0])) - dLast[i] - jolts).sort((a, b) => a - b);
      const jolt = 0.5 * (gs[3] + gs[4]);
      if (abs(jolt) > 0.1) jolts += jolt;
    }
    let mFl = 0;
    const fl = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const now = log(max(1, bars[i].c_depth[0])) - jolts;
      if (dHrs === 0) dBegin[i] = now;
      else dRoam += min((now - dLast[i]) ** 2, 0.02) / (SLACK * (2 - SLACK)) / M;
      if (dHrs > 1) dInner[i] += dLast[i];
      dLast[i] = now;
      fl[i] = bars[i].filled ? 0 : clip(log(max(1, bars[i].c_depth[0]) / max(1, bars[i].o_depth[0])), 0.2);
      mFl += fl[i] / M;
    }
    const unit = sqrt(dRoam / (40 + dHrs)), ends = 2 + SLACK * max(0, dHrs - 1);
    if (dHrs > 0) {
      for (let i = 0; i < M; i++) {
        deep[i] = clip((dLast[i] - (dBegin[i] + dLast[i] + SLACK * dInner[i]) / ends) / unit, 3.5);
        dFlow[i] = 0.94 * dFlow[i] + 0.06 * (fl[i] - mFl);
      }
    }
    dHrs++;
  }

  function updateCalm(bars, filled) {
    if (filled) return;
    const off = new Float64Array(M);
    for (let i = 0; i < M; i++) off[i] = 0.5 * log(barGkRs(bars[i])) - calmMid[i];
    const srt = [...off].sort((a, b) => a - b);
    const med = 0.5 * (srt[3] + srt[4]);
    calmHrs++;
    for (let i = 0; i < M; i++) {
      const wide = clip(off[i] - med, 1.1);
      calmMid[i] += wide / calmHrs;
      vState[i] = KEEP_V * vState[i] + KALMAN_V * (-wide - KEEP_V * vState[i]);
    }
  }

  function scoreModels() {
    for (const m of uModels) {
      let nll = 0;
      for (let i = 0; i < M; i++) {
        const total = 1 + m.s * m.s * m.doubt[i];
        const miss = units[i] - m.s * (m.d * deep[i] + m.state[i]);
        const far = 1 + (miss * miss) / (total * NU);
        const heed = (1 + 1 / NU) / far;
        const gain = (m.s * m.doubt[i]) / (1 / heed + m.s * m.s * m.doubt[i]);
        nll += 0.5 * ((NU + 1) * log(far) + log(total));
        m.state[i] = KEEP_U * (m.state[i] + gain * miss);
        m.doubt[i] = KEEP_U * KEEP_U * (1 - m.s * gain) * m.doubt[i] + FRESH_U * m.hidden;
      }
      m.score -= 0.4 * nll;
    }
    for (const vm of vModels) {
      let nll = 0;
      for (let i = 0; i < M; i++) {
        const pred = driftU[i] + vm.b * (vState[i] / 0.22) * sqrt(calmed[i]);
        const miss = (left[i] - pred) / sqrt(own1h[i]);
        nll += 0.5 * (NU + 1) * log(1 + (miss * miss) / NU);
      }
      vm.score -= 0.4 * nll;
    }
  }

  function learn(moves) {
    let num = 0, den = 1 / mktVar;
    for (let i = 0; i < M; i++) {
      const w = (i === JITOSOL || i === SOL ? 0.75 : 1) * beta[i] / usual[i];
      num += w * moves[i];
      den += w * beta[i];
    }
    const common = num / den, unsure = 1 / den;
    for (let i = 0; i < M; i++) {
      left[i] = moves[i] - beta[i] * common;
      const x = left[i] / sqrt(own1h[i]);
      past[i] = exp(-1 / 14) * past[i] + x / (1 + (x * x) / 0.5);
      units[i] = clip(left[i] / sqrt(usual[i]), 4);
    }
    scoreModels();
    for (let i = 0; i < M; i++) awake[i] += 0.14 * (min(16, (left[i] * left[i]) / calmed[i]) - awake[i]);
    stir += 0.10 * (min(16, (common * common) / mktVar) - stir);
    const pace = max(1 - exp(-1 / 120), 1 / (24 + hours));
    mktVar += pace * (min(common * common + unsure, 12 * mktVar) - mktVar);
    for (let i = 0; i < M; i++) {
      usual[i] += pace * (min(left[i] * left[i] + beta[i] * beta[i] * unsure, 10 * usual[i]) - usual[i]);
      cross[i] += pace * (clip(moves[i], 4 * sqrt(own1h[i] + beta[i] * beta[i] * mktVar)) * common - cross[i]);
      beta[i] = (cross[i] / mktVar + 0.5 * BETA_PRIOR[i]) / 1.5;
    }
  }

  function foretell() {
    let topU = -Infinity, sumU = 0;
    for (const m of uModels) topU = max(topU, m.score);
    driftU.fill(0);
    for (const m of uModels) {
      const w = exp(m.score - topU);
      sumU += w;
      for (let i = 0; i < M; i++) driftU[i] += w * m.s * (m.d * deep[i] + m.state[i]);
    }
    let topV = -Infinity, sumV = 0, bV = 0;
    for (const vm of vModels) topV = max(topV, vm.score);
    for (const vm of vModels) { const w = exp(vm.score - topV); sumV += w; bV += w * vm.b; }
    bV /= sumV;
    for (let i = 0; i < M; i++) {
      calmed[i] = usual[i] * exp(-SWELL * clip(vState[i], 0.85));
      const fixedU = 0.068 * deep[i] + 0.115 * past[i] + 0.15 * (dFlow[i] / 0.025);
      driftU[i] = 0.6 * (sqrt(usual[i]) * (driftU[i] / sumU) + sqrt(calmed[i]) * fixedU);
      driftV[i] = (0.5 * bV + 0.022) * (vState[i] / 0.22) * sqrt(calmed[i]);
      own1h[i] = calmed[i] * max(0.4, 1 + 0.55 * (awake[i] - 1) + 0.37 * (stir - 1));
    }
    market = mktVar * max(0.4, 1 + 0.70 * (stir - 1));
  }

  function updateHarAndLp(bars, lc, filled) {
    const r = new Float64Array(M);
    const idx = seenBars % LP_RING;
    for (let i = 0; i < M; i++) {
      r[i] = seenBars > 0 ? lc[i] - prevC[i] : 0;
      const lg = log(barGkRs(bars[i]));
      if (seenBars === 0) { gk6[i] = lg; gk24[i] = lg; gk120[i] = lg; }
      else {
        gk6[i] = 0.85 * gk6[i] + 0.15 * lg;
        gk24[i] = 0.96 * gk24[i] + 0.04 * lg;
        gk120[i] = 0.992 * gk120[i] + 0.008 * lg;
      }
      harRel[i] = exp(clip(0.25 * (lg - gk120[i]) + 0.45 * (gk6[i] - gk120[i]) + 0.30 * (gk24[i] - gk120[i]), 0.9));
      prevC[i] = lc[i];
      cdRing[i][idx] = log(max(1, bars[i].c_depth[0]));
      lpRing[i][idx] = lc[i];
    }
    z1.fill(0);
    if (seenBars > 0 && !filled) {
      let num = 0, den = 1 / market;
      for (let i = 0; i < M; i++) {
        const wt = (i === JITOSOL || i === SOL ? 0.75 : 1) * beta[i] / own1h[i];
        num += wt * r[i];
        den += wt * beta[i];
      }
      const f = num / den;
      for (let i = 0; i < M; i++) z1[i] = (r[i] - beta[i] * f) / sqrt(own1h[i]);
    }
    if (seenBars > 0) {
      const lag = min(LP_WIN, seenBars), oldIdx = (seenBars - lag) % LP_RING;
      const d = new Float64Array(M), rL = new Float64Array(M);
      let mD = 0, mR = 0;
      for (let i = 0; i < M; i++) {
        d[i] = (cdRing[i][idx] - cdRing[i][oldIdx]) / lag;
        rL[i] = (lpRing[i][idx] - lpRing[i][oldIdx]) / lag;
        mD += d[i] / M;
        mR += rL[i] / M;
      }
      for (let i = 0; i < M; i++) lp72[i] = (d[i] - mD) - 0.5 * (rL[i] - mR);
    }
    seenBars++;
  }

  function observe(bars) {
    const filled = bars.some((b) => b.filled);
    const lc = bars.map((b) => log(max(1e-12, b.c)));
    if (lastClose && !filled) learn(lc.map((x, i) => x - lastClose[i]));
    lastClose = lc;
    updateDepth(bars);
    updateCalm(bars, filled);
    hours++;
    foretell();
    updateHarAndLp(bars, lc, filled);
  }

  return { driftU, driftV, z1, harRel, lp72, observe };
}
