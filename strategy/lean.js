// The last step of every hour lets the finished book lean further towards the symbols' own drifts (own-drift.js). The new
// weights earn the drifts and pay for the trades, for the risk of the book they make, for the risk of the distance they add
// and a price on every unit of that distance. So the answer before stays the centre, a position that carries risk without a
// drift shrinks, and only a drift that clearly outweighs its trade is followed, for as long as it lasts. The price rises with
// the distance used so far: a path full of drifts follows the stronger ones only.
import { distance, grossOf, settle } from './descent.js';
import { createOwnDrifts } from './own-drift.js';
import { SYMBOLS } from './universe.js';

const { max, min, trunc } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const WINDOW = 504; // scored hours
const HORIZON = 15; // hours over which a trade has to earn its cost, fewer at the end of the window
const WHOLE = 70; // aversion to the variance of an hour of the whole book
const APART = 30; // and of the distance from the answer before
const RATE = 0.003575; // hourly return asked of a unit of distance, per unit of the mean distance so far
const USUAL = 0.08; // the mean distance a path starts from
const USUAL_HOURS = 200; // hours that it counts for
const FARTHEST = 0.4; // largest distance from the answer before, summed over the symbols

/** `observe` takes a closed hour, `decide` the answer to it and what a trade costs by symbol; it returns the answer moved. */
export function createLean() {
  const readOwnDrifts = createOwnDrifts(), Q = new Float64Array(M * M), a = new Float64Array(M), trade = new Float64Array(M);
  const book = new Float64Array(M), held = new Float64Array(M);
  let own = null, hours = 0, used = USUAL_HOURS * USUAL;

  // Risk of the whole book and of the distance, both over the variances ahead: one matrix, and a pull back to the book.
  function weigh({ drift, own: apart, market, beta }) {
    for (let i = 0; i < M; i++) {
      a[i] = drift[i];
      for (let j = 0; j < M; j++) {
        const shared = beta[i] * beta[j] * market + (i === j ? apart[i] : 0);
        Q[i * M + j] = (WHOLE + APART) * shared;
        a[i] += APART * shared * book[j];
      }
    }
  }

  function answerOf(w) {
    const out = {};
    for (let i = 0; i < M; i++) {
      const q = trunc(w[i] * GRID);
      if (q !== 0) out[SYMBOLS[i]] = q / GRID;
    }
    return out;
  }

  return {
    observe(hour) {
      own = readOwnDrifts(hour);
    },
    decide(answer, costs) {
      if (!own) return answer;
      for (let i = 0; i < M; i++) {
        book[i] = answer[SYMBOLS[i]] || 0;
        trade[i] = costs[i] / max(1, min(HORIZON, WINDOW - hours));
      }
      if (hours === 0) held.set(book);
      weigh(own);
      let w = settle(held.slice(), { Q, a, held, trade, book }, RATE * used / (USUAL_HOURS + hours));
      if (!(grossOf(w) <= 1)) w = book;
      const far = distance(w, book), share = far > FARTHEST ? FARTHEST / far : 1;
      for (let i = 0; i < M; i++) held[i] = book[i] + share * (w[i] - book[i]);
      used += share * far;
      hours++;
      return answerOf(held);
    },
  };
}
