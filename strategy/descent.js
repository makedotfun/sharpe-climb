// The weights that are best for a'w - w'Qw / 2 less three charges: trade[i] a unit of distance from the weights held, away a
// unit of distance from the book, and a price on gross. Every symbol in turn goes to its own best point while the others
// stand still, until none moves; the price on gross is the lowest that keeps the gross within one.
import { SYMBOLS } from './universe.js';

const { abs, max, min } = Math;
const M = SYMBOLS.length;
const SWEEPS = 40;
const STILL = 1e-8; // largest move of a sweep that counts as none
const ROUNDS = 11; // halvings of the range of a price
const FIRST = 2e-4; // where the search for a price starts, and where it ends
const LAST = 0.05;
const slope = new Float64Array(M);

export const grossOf = (w) => { let sum = 0; for (let i = 0; i < M; i++) sum += abs(w[i]); return sum; };
export const distance = (w, book) => { let sum = 0; for (let i = 0; i < M; i++) sum += abs(w[i] - book[i]); return sum; };

// Where a x - q x^2 / 2 less c1 |x - k1|, c2 |x - k2| and c3 |x - k3| is highest, for kinks in order: from the left, the first
// piece whose own peak does not lie beyond it, or the kink where the slope changes sign.
function peakBetween(a, q, k1, c1, k2, c2, k3, c3) {
  let pull = a + c1 + c2 + c3;
  if (pull <= q * k1) return pull / q;
  pull -= 2 * c1;
  if (pull <= q * k1) return k1;
  if (pull <= q * k2) return pull / q;
  pull -= 2 * c2;
  if (pull <= q * k2) return k2;
  if (pull <= q * k3) return pull / q;
  pull -= 2 * c3;
  return pull <= q * k3 ? k3 : pull / q;
}

function peak(a, q, k1, c1, k2, c2, k3, c3) {
  if (k1 > k2) return peak(a, q, k2, c2, k1, c1, k3, c3);
  if (k2 <= k3) return peakBetween(a, q, k1, c1, k2, c2, k3, c3);
  return k1 <= k3 ? peakBetween(a, q, k1, c1, k3, c3, k2, c2) : peakBetween(a, q, k3, c3, k1, c1, k2, c2);
}

// Moves w to the best weights at these prices.
function descend(w, { Q, a, held, trade, book }, away, gross) {
  for (let i = 0; i < M; i++) {
    slope[i] = a[i];
    for (let j = 0; j < M; j++) slope[i] -= Q[i * M + j] * w[j];
  }
  for (let sweep = 0, most = 1; sweep < SWEEPS && most > STILL; sweep++) {
    most = 0;
    for (let i = 0; i < M; i++) {
      const row = i * M, q = Q[row + i], x = peak(slope[i] + q * w[i], q, held[i], trade[i], book[i], away, 0, gross);
      const move = max(-1, min(1, x)) - w[i];
      if (move === 0) continue;
      w[i] += move;
      for (let j = 0; j < M; j++) slope[j] -= Q[row + j] * move;
      most = max(most, abs(move));
    }
  }
}

/** Moves w to its best place at the lowest price for which `fits` holds; `place` moves w to the best place at a price. */
export function cheapest(w, place, fits) {
  place(0);
  if (fits(w)) return w;
  let low = 0, high = FIRST;
  for (place(high); !fits(w) && high < LAST; place(high)) { low = high; high *= 2; }
  for (let round = 0; round < ROUNDS; round++) {
    const price = 0.5 * (low + high);
    place(price);
    if (fits(w)) high = price;
    else low = price;
  }
  place(high);
  return w;
}

const withinOne = (w) => grossOf(w) <= 1;

/** Moves w to the best weights with a gross of one at most, at a price of `away` on the distance from the book. */
export const settle = (w, problem, away) => cheapest(w, (gross) => descend(w, problem, away, gross), withinOne);
