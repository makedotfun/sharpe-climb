// A tilt of whatever book the head answers toward the drift of each symbol against the group, from closed bars only.
//
// - The path's own volatility vs: the root mean square of the cut returns since the start (r^2 cut at 16 times its
//   96-hour average), with 24 hours of the symbol's usual volatility mixed in. q = r / vs.
// - One common factor with fixed loadings: f = sum of the factor weights times q (cut at 3). Each symbol's own move is
//   e = q - loading x f, cut at 0.35.
// - Three views of the drift: momentum m, the average of e (18 h); depth d, the symbol's log pool depth against the
//   group's less its own average (96 h); range v, the log of the hour's log range against the group's, its 5-hour
//   average less its 168-hour one. a = (0.95 m + s (0.31 d - 0.085 v)) x sqrt(vs x usual vol), s = sqrt(1 - loading^2)
//   / 0.606, the symbol's own share of risk.
// - The covariance: a common part from the factor's recent size and an own part from each symbol's recent residuals.
// - The book: drift-solver.js. The price of moving from the head's book is steered every hour by how far this path has
//   moved so far against 0.09 an hour. Until 168 bars are closed the head's answer unchanged, with our own book and the
//   pace counters at zero (the signals are fed from the first bar); on any missing value, the head's answer.
import { solveTilt } from './drift-solver.js';
import { createNudge } from './nudge.js';
import { SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const GRID = 1000000;
const FEE_BPS = Object.freeze({ CBBTC: 4, FARTCOIN: 25, JITOSOL: 4, POPCAT: 25, RAY: 25, SOL: 25, WETH: 4, WIF: 25 });
const USUAL_VOL = Object.freeze({ CBBTC: 0.00596, FARTCOIN: 0.01339, JITOSOL: 0.00652, POPCAT: 0.01294, RAY: 0.01182, SOL: 0.00695, WETH: 0.00608, WIF: 0.01056 });
const LOADING = Object.freeze({ CBBTC: 0.711, FARTCOIN: 0.804, JITOSOL: 0.885, POPCAT: 0.743, RAY: 0.745, SOL: 0.881, WETH: 0.811, WIF: 0.823 });

export const DRIFT_DEFAULTS = Object.freeze({
  priorHours: 24, // hours of the usual volatility mixed into the path's own
  wMom: 0.95,
  wDepth: 0.31, // depth and range are also scaled by sqrt(1 - loading^2) / 0.606, each symbol's own share of risk
  wRange: 0.085, // enters with a minus sign
  ownClip: 0.35, // the own move e is cut at plus and minus this
  momLife: 18,
  rangeFastLife: 5,
  ownFastLife: 5, // hours, of the fast average of each symbol's own variance
  depthLife: 96,
  riskHead: 40, // price of the risk shared with the head's book
  riskOwn: 100, // price of the tilt's own risk
  cap: 0.2, // no weight differs from the head's by more than this
  awayLife: 7, // hours a trade's cost is spread over when it leads away from the head's weight
  backLife: 14, // and when it leads back toward it
  priceLevel: 0.00052, // the price of each unit moved from the head's book, when the path is on its pace
  movePace: 0.09, // the move an hour the price steers toward
  paceHours: 168, // a path ahead of its pace by this many hours' moves pays e times the level
  minBars: 168, // until this many bars are closed: the head's answer, our book and the pace counters at zero
});

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
function allFinite(v) {
  for (let i = 0; i < v.length; i++) if (!finite(v[i])) return false;
  return true;
}
const clip = (x, c) => Math.max(-c, Math.min(c, x));

// Averages with a half-life that start empty and are divided by the weight seen so far: one value or one per symbol.
function average(life, n = M) {
  const decay = Math.pow(0.5, 1 / life);
  const sum = new Float64Array(n);
  let weight = 0;
  return {
    value: new Float64Array(n),
    push(x) {
      weight = decay * weight + 1;
      for (let i = 0; i < n; i++) {
        sum[i] = decay * sum[i] + x[i];
        this.value[i] = sum[i] / weight;
      }
    },
  };
}

function costOf(i, bar) {
  let impact = 0;
  for (const d of bar.c_depth) impact += 10000 / d;
  return (FEE_BPS[SYMBOLS[i]] + 2) / 10000 + impact;
}

function barUsable(b) {
  if (!b || !(finite(b.c) && b.c > 0) || !(finite(b.h) && finite(b.l) && b.l > 0 && b.h >= b.l)) return false;
  return Array.isArray(b.c_depth) && b.c_depth.length > 0 && b.c_depth.every((d) => finite(d) && d > 0);
}

const barsUsable = (hour) => Boolean(hour && hour.bars) && SYMBOLS.every((s) => barUsable(hour.bars[s]));

const LOAD = SYMBOLS.map((s) => LOADING[s]);
const USUAL = SYMBOLS.map((s) => USUAL_VOL[s]);
const OWN_SHARE = LOAD.map((l) => Math.sqrt(1 - l * l) / 0.606);
const FACTOR_W = (() => {
  const denom = 1 + LOAD.reduce((acc, l) => acc + (l * l) / (1 - l * l), 0);
  return LOAD.map((l) => l / (1 - l * l) / denom);
})();

// The cross-sectional views read straight off the bars: log depth and log range, each less the group's mean.
function readViews(hour, depth, range) {
  let dMean = 0;
  let rMean = 0;
  for (let i = 0; i < M; i++) {
    const b = hour.bars[SYMBOLS[i]];
    depth[i] = Math.log(b.c_depth[0]);
    range[i] = Math.log(Math.max(Math.log(b.h / b.l), 0.0005));
    dMean += depth[i] / M;
    rMean += range[i] / M;
  }
  for (let i = 0; i < M; i++) {
    depth[i] -= dMean;
    range[i] -= rMean;
  }
}

// The covariance's pieces: own residual variance per symbol and the common factor's variance.
function createRisk(o) {
  const u2 = new Float64Array(M);
  const u96 = average(96);
  const own6 = average(o.ownFastLife);
  const own240 = average(240);
  const f24 = average(24, 1);
  const f240 = average(240, 1);
  const risk = { own: new Float64Array(M), factorVar: 0 };
  risk.push = (r, f, vs) => {
    for (let i = 0; i < M; i++) {
      const u = r[i] - LOAD[i] * f * vs[i];
      u2[i] = u * u;
    }
    u96.push(u2);
    for (let i = 0; i < M; i++) u2[i] = Math.min(u2[i], 36 * u96.value[i]);
    own6.push(u2);
    own240.push(u2);
    for (let i = 0; i < M; i++) risk.own[i] = 0.85 * own6.value[i] + 0.15 * own240.value[i];
    f24.push([Math.min(f * f, 9)]);
    f240.push([f * f]);
    risk.factorVar = 0.85 * f24.value[0] + 0.15 * f240.value[0];
  };
  const lv = new Float64Array(M);
  const S = SYMBOLS.map(() => new Float64Array(M));
  risk.matrix = (vs) => {
    for (let i = 0; i < M; i++) lv[i] = LOAD[i] * vs[i] * Math.sqrt(risk.factorVar);
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) S[i][j] = lv[i] * lv[j] + (i === j ? risk.own[i] : 0);
    return S;
  };
  return risk;
}

function createSignals(o) {
  const lastLog = new Float64Array(M);
  const r = new Float64Array(M);
  const r2 = new Float64Array(M);
  const e = new Float64Array(M);
  const depth = new Float64Array(M);
  const range = new Float64Array(M);
  const cutSum = new Float64Array(M);
  const a96 = average(96);
  const mom = average(o.momLife);
  const depthAvg = average(o.depthLife);
  const rangeFast = average(o.rangeFastLife);
  const rangeSlow = average(168);
  const risk = createRisk(o);
  const st = { bars: 0, vs: new Float64Array(M), alpha: new Float64Array(M), risk };
  st.update = (hour) => {
    for (let i = 0; i < M; i++) {
      const c = Math.log(hour.bars[SYMBOLS[i]].c);
      r[i] = st.bars > 0 ? c - lastLog[i] : 0;
      lastLog[i] = c;
    }
    readViews(hour, depth, range);
    depthAvg.push(depth);
    rangeFast.push(range);
    rangeSlow.push(range);
    st.bars += 1;
    if (st.bars < 2) return;
    for (let i = 0; i < M; i++) r2[i] = r[i] * r[i];
    a96.push(r2);
    let f = 0;
    for (let i = 0; i < M; i++) {
      cutSum[i] += Math.min(r2[i], 16 * a96.value[i]);
      st.vs[i] = Math.sqrt((cutSum[i] + o.priorHours * USUAL[i] * USUAL[i]) / (st.bars - 1 + o.priorHours));
      f += FACTOR_W[i] * clip(r[i] / st.vs[i], 3);
    }
    for (let i = 0; i < M; i++) e[i] = clip(r[i] / st.vs[i] - LOAD[i] * f, o.ownClip);
    mom.push(e);
    risk.push(r, f, st.vs);
    for (let i = 0; i < M; i++) {
      const v = rangeFast.value[i] - rangeSlow.value[i];
      const views = o.wDepth * (depth[i] - depthAvg.value[i]) - o.wRange * v;
      const drift = o.wMom * mom.value[i] + OWN_SHARE[i] * views;
      st.alpha[i] = drift * Math.sqrt(st.vs[i] * USUAL[i]);
    }
  };
  return st;
}

function toAnswer(vec) {
  let total = 0;
  for (let i = 0; i < M; i++) total = total + Math.abs(vec[i]);
  const shrink = Math.min(1, 1 / Math.max(total, 1e-12));
  const answer = {};
  for (let i = 0; i < M; i++) {
    const micro = Math.trunc(vec[i] * shrink * GRID);
    if (micro !== 0) answer[SYMBOLS[i]] = micro / GRID;
  }
  return answer;
}

export function createDriftTilt(options = {}) {
  const o = { ...DRIFT_DEFAULTS, ...options };
  const sig = createSignals(o);
  const nudge = createNudge(sig);
  const prev = new Array(M).fill(0);
  const pace = { sum: 0, n: 0, acts: 0 };

  const answerWith = (book) => {
    const answer = toAnswer(book);
    for (let i = 0; i < M; i++) prev[i] = answer[SYMBOLS[i]] ?? 0;
    return answer;
  };

  // The head's answer unchanged (its finite weights), our last book then the head's.
  const passHead = (headAnswer, h) => {
    const answer = {};
    SYMBOLS.forEach((s, i) => {
      if (h[i] !== 0) answer[s] = headAnswer[s];
      prev[i] = h[i];
    });
    return answer;
  };

  const h = new Array(M).fill(0);
  const costAway = new Float64Array(M);
  const costBack = new Float64Array(M);
  const readHead = (headAnswer) => {
    for (let i = 0; i < M; i++) {
      const w = headAnswer ? headAnswer[SYMBOLS[i]] : undefined;
      h[i] = headAnswer && finite(w) ? w : 0;
    }
  };

  const tilt = (hour, headAnswer) => {
    readHead(headAnswer);
    if (!barsUsable(hour)) return passHead(headAnswer, h);
    sig.update(hour);
    if (sig.bars < o.minBars) {
      prev.fill(0);
      const answer = passHead(headAnswer, h);
      prev.fill(0);
      return answer;
    }
    if (!allFinite(sig.alpha) || !allFinite(sig.vs)) return passHead(headAnswer, h);
    const ahead = pace.sum - o.movePace * pace.n;
    if (ahead > 0) pace.acts += 1;
    const p = o.priceLevel * Math.exp(Math.min(20, ahead / (o.movePace * o.paceHours)));
    for (let i = 0; i < M; i++) {
      const c = costOf(i, hour.bars[SYMBOLS[i]]);
      costAway[i] = c / o.awayLife;
      costBack[i] = c / o.backLife;
    }
    const S = sig.risk.matrix(sig.vs);
    const x = solveTilt({
      a: sig.alpha, h, prev, S, riskHead: o.riskHead, riskOwn: o.riskOwn, cap: o.cap, p, costAway, costBack, linear: null,
    });
    if (!allFinite(x)) return passHead(headAnswer, h);
    const answer = answerWith(x);
    if (h.some((w) => w !== 0)) {
      let moved = 0;
      for (let i = 0; i < M; i++) moved = moved + Math.abs(prev[i] - h[i]);
      pace.sum += moved;
      pace.n += 1;
    }
    return answer;
  };
  // The tilt's answer, nudged once more (nudge.js) on every hour with usable bars once enough of them are closed.
  const nudged = (hour, headAnswer) => {
    const answer = tilt(hour, headAnswer);
    if (!barsUsable(hour)) return answer;
    const ready = sig.bars >= o.minBars && allFinite(sig.alpha) && allFinite(sig.vs);
    return nudge(hour, answer, SYMBOLS.map((s, i) => costOf(i, hour.bars[s])), ready);
  };
  nudged.guard = pace;
  nudged.alpha = sig.alpha;
  return nudged;
}
