// The last nudge to a finished book. Around the tilt's answer it asks once more what every weight is worth: the drift is
// what the tilt foretells joined with the currents of the single symbols (currents.js), the risk is the tilt's own, and the
// whole book has to pay for it, not only what is added. Three things keep the nudge small: the risk of the distance itself
// weighs heavily, so it is spread over the symbols; every unit of distance has a price, which rises with what the path has
// used so far; and what a path may use in all is counted out by the hour.
import { createCurrents } from './currents.js';
import { distance, grossOf, settle } from './descent.js';
import { SYMBOLS } from './universe.js';

const { max, min, trunc } = Math;
const M = SYMBOLS.length;
const GRID = 1000000;
const LENGTH = 504; // scored hours of a path
const TILT = 0.7; // shares of the two readings of the drift
const CURRENTS = 0.33;
const LEAVE = 10; // hours in which a trade away from the finished book has to earn its cost
const RETURN = 12; // and one back towards it
const CAUTION = 130; // aversion to the variance of an hour of the whole book
const PULL = 130; // and of the distance from the finished book
const PRICE = 0.0032; // hourly return asked of a unit of distance, per unit of the mean distance so far
const FIRST = { hours: 200, distance: 0.08 }; // a path starts as if this mean distance had been used for these hours
const OWN_TAIL = 1.6; // variance to come per unit of the measured one
const COMMON_TAIL = 0.8;
const RATION = 0.096; // distance that every hour adds to what may be used, on top of RESERVE
const RESERVE = 1.5;

/** `signals` are the tilt's; the function returned takes a closed hour, the finished answer to it and what trades cost. */
export function createNudge(signals) {
  const currents = createCurrents(), Q = new Float64Array(M * M), a = new Float64Array(M), trade = new Float64Array(M);
  let held = null, hours = 0, used = 0;

  function weigh(book, costs) {
    const risk = signals.risk.matrix(signals.vs), { own } = signals.risk, left = LENGTH - hours;
    for (let i = 0; i < M; i++) {
      const leave = costs[i] / max(1, min(LEAVE, left)), back = costs[i] / max(1, min(RETURN, left));
      const above = held[i] > book[i] ? 1 : -1;
      trade[i] = 0.5 * (leave + back);
      a[i] = TILT * signals.alpha[i] + CURRENTS * currents.drift[i] - 0.5 * above * (leave - back);
      for (let j = 0; j < M; j++) {
        const variance = COMMON_TAIL * risk[i][j] + (i === j ? (OWN_TAIL - COMMON_TAIL) * own[i] : 0);
        Q[i * M + j] = (CAUTION + PULL) * variance;
        a[i] += PULL * variance * book[j];
      }
    }
  }

  function move(answer, costs) {
    const book = Float64Array.from(SYMBOLS, (s) => answer[s] || 0);
    held ??= book;
    weigh(book, costs);
    const price = PRICE * (FIRST.hours * FIRST.distance + used) / (FIRST.hours + hours);
    const best = settle(held.slice(), { Q, a, held, trade, book }, price), far = distance(best, book);
    hours++;
    const share = min(1, max(0, RATION * hours + RESERVE - used) / max(far, 1e-9));
    const next = book.map((x, i) => x + share * (best[i] - x)), gross = max(1, grossOf(next));
    if (!(gross <= 1.01)) return answer;
    held = next.map((x) => trunc(x / gross * GRID) / GRID);
    used += distance(held, book);
    return Object.fromEntries(SYMBOLS.map((s, i) => [s, held[i]]).filter(([, x]) => x !== 0));
  }

  return (hour, answer, costs, ready) => {
    currents.observe(SYMBOLS.map((s) => hour.bars[s]));
    return ready ? move(answer, costs) : answer;
  };
}
