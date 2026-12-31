// Two-stage lean towards the symbols' own drifts (own-drift.js). Stage one reproduces the reference lean book around the
// overlay's answer; stage two takes a bounded, paired-covariance and simple-return-convexity aware step from that reference
// book. A smooth quartic distance price rises when cumulative move approaches its soft target so paths with persistent
// drifts stay safely inside the move budget even after downstream tilts.
import { distance, grossOf, settle } from './descent.js';
import { createOwnDrifts } from './own-drift.js';
import { JITOSOL, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';

const { abs, max, min, sign, trunc } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const WINDOW = 504; // scored hours

const FIRST_STAGE = {
  horizon: 15, whole: 60, apart: 30, rate: 0.00325, usual: 0.08, usualHours: 200,
  farthest: 0.4, softTarget: 0, usePair: false, key: 'drift',
};
const SECOND_STAGE = {
  horizon: 17, whole: 80, apart: 33, rate: 0.005, usual: 0.059, usualHours: 120,
  farthest: 0.2, softTarget: 0.059, usePair: true, key: 'nextDrift',
};

function createStage(cfg) {
  const Q = new Float64Array(M * M), a = new Float64Array(M), trade = new Float64Array(M);
  const book = new Float64Array(M), held = new Float64Array(M);
  let hours = 0, used = cfg.usualHours * cfg.usual;

  function weigh(view) {
    const mu = view[cfg.key], { own: apart, market, beta, pairCov } = view;
    for (let i = 0; i < M; i++) {
      a[i] = mu[i];
      for (let j = 0; j < M; j++) {
        let shared = beta[i] * beta[j] * market + (i === j ? apart[i] : 0);
        if (cfg.usePair && ((i === JITOSOL && j === SOL) || (i === SOL && j === JITOSOL))) shared += pairCov;
        Q[i * M + j] = (cfg.whole + cfg.apart) * shared;
        a[i] += cfg.apart * shared * book[j];
      }
    }
  }

  return {
    held,
    step(center, costs, view) {
      for (let i = 0; i < M; i++) {
        book[i] = center[i];
        trade[i] = costs[i] / max(1, min(cfg.horizon, WINDOW - hours));
      }
      if (hours === 0) held.set(book);
      weigh(view);
      const meanUsed = used / (cfg.usualHours + hours);
      let price = (cfg.rate * used) / (cfg.usualHours + hours);
      if (cfg.softTarget > 0 && meanUsed > cfg.softTarget) {
        const ratio = meanUsed / cfg.softTarget, sq = ratio * ratio;
        price *= sq * sq;
      }
      let w = settle(held.slice(), { Q, a, held, trade, book }, price);
      if (!(grossOf(w) <= 1)) w = book;
      const far = distance(w, book), share = far > cfg.farthest ? cfg.farthest / far : 1;
      for (let i = 0; i < M; i++) held[i] = book[i] + share * (w[i] - book[i]);
      used += share * far;
      hours++;
      return held;
    },
  };
}

function quantiseWithinOne(vec, refMicro) {
  const q = new Int32Array(M);
  let gross = 0;
  for (let i = 0; i < M; i++) {
    q[i] = trunc(vec[i] * GRID);
    gross += abs(q[i]);
  }
  while (gross > GRID) {
    let pick = -1, best = 0;
    for (let i = 0; i < M; i++) {
      const excess = abs(q[i]) - abs(refMicro[i]);
      if (excess > best) { best = excess; pick = i; }
    }
    if (pick < 0) break;
    q[pick] -= sign(q[pick]);
    gross--;
  }
  const out = {};
  for (let i = 0; i < M; i++) {
    if (q[i] !== 0) out[SYMBOLS[i]] = q[i] / GRID;
  }
  return out;
}

/** `observe` takes a closed hour, `decide` the answer to it and what a trade costs by symbol; it returns the answer moved. */
export function createLean() {
  const readOwnDrifts = createOwnDrifts();
  const first = createStage(FIRST_STAGE), second = createStage(SECOND_STAGE);
  const center0 = new Float64Array(M), center1 = new Float64Array(M), refMicro = new Int32Array(M);
  let own = null;

  return {
    observe(hour) {
      own = readOwnDrifts(hour);
    },
    decide(answer, costs) {
      if (!own) return answer;
      for (let i = 0; i < M; i++) center0[i] = answer[SYMBOLS[i]] || 0;
      const w1 = first.step(center0, costs, own);
      for (let i = 0; i < M; i++) {
        refMicro[i] = trunc(w1[i] * GRID);
        center1[i] = refMicro[i] / GRID;
      }
      const w2 = second.step(center1, costs, own);
      return quantiseWithinOne(w2, refMicro);
    },
  };
}
