// A last step towards a book that knows both readings of the symbols' own drifts: the currents of flow.js, which weighs how
// much the depth of the pools tells on this path, and own-drift.js, which counts every hour by its variance.
//
// The book is the best one for the drifts and for the returns the finished answer implies, less what its trades cost, its risk
// on the covariance of overlay.js and a price on every unit of distance from the answer. The price keeps it at the answer
// wherever the drifts say little, so the distance goes to the few positions that earn most for it. The book trades from its
// own last weights, and the answer goes the share LEAN of the way to it.
import { settle } from './descent.js';
import { createFlow } from './flow.js';
import { createOwnDrifts } from './own-drift.js';
import { SYMBOLS } from './universe.js';

const { log, trunc } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const AVERSION = 85; // per unit of hourly variance
const TRUST = 0.5; // weight of the returns for which the finished answer would be the best book
const CURRENT = 0.35; // weight of the drifts of flow.js
const OWN = 0.55; // and of those of own-drift.js
const HOLD = 15; // hours over which a trade has to earn its cost
const AWAY = 0.00018; // hourly return asked of a unit of distance from the answer
const LEAN = 0.45; // how far the answer goes towards the book

/** `observe` takes a closed hour, `decide` the answer to it, the covariance and what a trade costs; it returns the answer moved. */
export function createBothDrifts() {
  const flow = createFlow(), readOwnDrifts = createOwnDrifts();
  const Q = new Float64Array(M * M), a = new Float64Array(M), book = new Float64Array(M);
  let own = null, far = null;

  function weigh(sigma) {
    for (let i = 0; i < M; i++) {
      a[i] = CURRENT * flow.drift[i] + OWN * own.drift[i];
      for (let j = 0; j < M; j++) {
        Q[i * M + j] = AVERSION * sigma[i][j];
        a[i] += TRUST * Q[i * M + j] * book[j];
      }
    }
  }

  return {
    observe(hour, logClose) {
      const depth = (side) => SYMBOLS.map((s) => log(hour.bars[s][side][0]));
      flow.observe(Array.from(logClose), depth('o_depth'), depth('c_depth'));
      own = readOwnDrifts(hour);
    },
    decide(answer, sigma, costs) {
      if (!own || !sigma) return answer;
      for (let i = 0; i < M; i++) book[i] = answer[SYMBOLS[i]] || 0;
      weigh(sigma);
      const held = far ?? book.slice(), w = settle(held.slice(), { Q, a, held, trade: costs.map((c) => c / HOLD), book }, AWAY);
      if (!w.every(Number.isFinite)) return answer;
      far = w;
      const out = {};
      for (let i = 0; i < M; i++) {
        const q = trunc((book[i] + LEAN * (w[i] - book[i])) * GRID);
        if (q !== 0) out[SYMBOLS[i]] = q / GRID;
      }
      return out;
    },
  };
}
