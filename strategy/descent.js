import { SYMBOLS } from './universe.js';

const { abs } = Math;
const M = SYMBOLS.length;
const SWEEPS = 40;
const STILL = 1e-8;
const ROUNDS = 11;
const FIRST = 2e-4;
const LAST = 0.05;
const slope = new Float64Array(M);

export function grossOf(w) {
  let sum = 0;
  for (let i = 0; i < M; i++) sum += abs(w[i]);
  return sum;
}

export function distance(w, book) {
  let sum = 0;
  for (let i = 0; i < M; i++) sum += abs(w[i] - book[i]);
  return sum;
}

function peak3(a, q, k1, c1, k2, c2, k3, c3) {
  if (k1 > k2) { let tk = k1; k1 = k2; k2 = tk; let tc = c1; c1 = c2; c2 = tc; }
  if (k2 > k3) {
    let tk = k2; k2 = k3; k3 = tk; let tc = c2; c2 = c3; c3 = tc;
    if (k1 > k2) { tk = k1; k1 = k2; k2 = tk; tc = c1; c1 = c2; c2 = tc; }
  }
  let pull = a + c1 + c2 + c3;
  const q1 = q * k1;
  if (pull <= q1) return pull / q;
  pull -= 2 * c1;
  if (pull <= q1) return k1;
  const q2 = q * k2;
  if (pull <= q2) return pull / q;
  pull -= 2 * c2;
  if (pull <= q2) return k2;
  const q3 = q * k3;
  if (pull <= q3) return pull / q;
  pull -= 2 * c3;
  return pull <= q3 ? k3 : pull / q;
}

function descend(w, problem, away, gross) {
  const { Q, a, held, trade, book } = problem;
  const w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3], w4 = w[4], w5 = w[5], w6 = w[6], w7 = w[7];
  for (let i = 0; i < M; i++) {
    const r = i * M;
    slope[i] = a[i] - Q[r] * w0 - Q[r + 1] * w1 - Q[r + 2] * w2 - Q[r + 3] * w3 - Q[r + 4] * w4 - Q[r + 5] * w5 - Q[r + 6] * w6 - Q[r + 7] * w7;
  }
  for (let sweep = 0, most = 1; sweep < SWEEPS && most > STILL; sweep++) {
    most = 0;
    for (let i = 0; i < M; i++) {
      const row = i * M, q = Q[row + i], wi = w[i];
      const x = peak3(slope[i] + q * wi, q, held[i], trade[i], book[i], away, 0, gross);
      const nx = x < -1 ? -1 : x > 1 ? 1 : x;
      const move = nx - wi;
      if (move === 0) continue;
      w[i] = nx;
      slope[0] -= Q[row] * move;
      slope[1] -= Q[row + 1] * move;
      slope[2] -= Q[row + 2] * move;
      slope[3] -= Q[row + 3] * move;
      slope[4] -= Q[row + 4] * move;
      slope[5] -= Q[row + 5] * move;
      slope[6] -= Q[row + 6] * move;
      slope[7] -= Q[row + 7] * move;
      const am = move < 0 ? -move : move;
      if (am > most) most = am;
    }
  }
}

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

export const settle = (w, problem, away) => cheapest(w, (gross) => descend(w, problem, away, gross), withinOne);
