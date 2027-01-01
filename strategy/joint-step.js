// The last step: towards the one book that three readings of the symbols' own drifts agree on.
//
// tide.js, own-drift.js and currents.js read the same hidden drifts and err in different ways, and so do their variances. The
// steps before follow one or two readings each, every one for itself, and leave positions that none of them would hold alone.
// Here one book is weighed against all three at once: it earns their drifts and, for a small part, the returns for which the
// answer before would be the best book; it pays for its risk, for the risk of the departure, for its trades and a price on
// every unit of distance from that answer. The price rises and falls with the distance used so far on the path, so that the
// mean distance stays near PACE.
import { createCurrents } from './currents.js';
import { createExitReserve } from './exit-reserve.js';
import { settle } from './descent.js';
import { SYMBOLS } from './universe.js';

const { abs, trunc } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const TIDE = 0.32; // weight of the drifts of tide.js
const OWN = 0.3; // of those of own-drift.js
const OWN_NEXT = 0.28; // of its outlook with the faster filter
const CURRENTS = 0.17; // and of those of currents.js
const TRUST = 0.17; // weight of the returns for which the answer before would be the best book
const AVERSION = 190; // per unit of hourly variance
const DEPARTURE = 40; // aversion to the own variance of the distance from the answer before
const SHARED = 0.27; // of the market's variance that counts: the steps before have paid for it already
const HOLD = 15.4; // hours over which a trade has to earn its cost
const AWAY = 0.000227; // hourly return asked of a unit of distance, on a path at its pace
const PACE = 0.0955; // mean distance aimed at
const PACE_HOURS = 200; // hours that the pace counts for at the start
const LEAN = 0.75; // how far the answer goes towards the book

/** Returns a function from a closed hour, the answer before, two readings of the hour and the costs of a trade to the answer moved. */
export function createJointStep() {
  const reserve = createExitReserve();
  const currents = createCurrents(), Q = new Float64Array(M * M), a = new Float64Array(M), book = new Float64Array(M), w = new Float64Array(M);
  let held = null, used = PACE_HOURS * PACE, hours = PACE_HOURS;

  // The mean of the covariances of tide.js and own-drift.js, and the returns to earn.
  function weigh(tide, own) {
    for (let i = 0; i < M; i++) {
      const apart = 0.5 * (tide.own[i] + own.own[i]);
      a[i] = TIDE * tide.drift[i] + OWN * own.drift[i] + OWN_NEXT * own.nextDrift[i] + CURRENTS * currents.drift[i];
      a[i] += DEPARTURE * apart * book[i];
      for (let j = 0; j < M; j++) {
        const market = tide.betas[i] * tide.betas[j] * tide.market + own.beta[i] * own.beta[j] * own.market;
        const risk = AVERSION * (0.5 * SHARED * market + (i === j ? apart : 0));
        Q[i * M + j] = risk + (i === j ? DEPARTURE * apart : 0);
        a[i] += TRUST * risk * book[j];
      }
    }
  }

  // The share LEAN of the way to the book, within a gross of one; keeps count of the distance.
  function move() {
    let gross = 0, far = 0;
    for (let i = 0; i < M; i++) {
      w[i] = book[i] + LEAN * (held[i] - book[i]);
      gross += abs(w[i]);
    }
    const out = {}, scale = gross > 1 ? 1 / gross : 1;
    for (let i = 0; i < M; i++) {
      const units = trunc(w[i] * scale * GRID);
      far += abs(units / GRID - book[i]);
      if (units !== 0) out[SYMBOLS[i]] = units / GRID;
    }
    used += far;
    hours++;
    return out;
  }

  return (hour, answer, { tide, own }, costs) => {
    currents.observe(SYMBOLS.map((s) => hour.bars[s]));
    if (!own) return answer;
    for (let i = 0; i < M; i++) book[i] = answer[SYMBOLS[i]] || 0;
    weigh(tide, own);
    const from = held ?? book, pace = used / hours / PACE;
    const next = settle(Float64Array.from(from), { Q, a, held: from, trade: costs.map((c) => c / HOLD), book }, AWAY * pace * pace);
    if (!next.every(Number.isFinite)) return answer;
    held = next;
    return reserve(move(), tide, own, currents.drift, costs);
  };
}
