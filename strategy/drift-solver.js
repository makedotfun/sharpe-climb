// The tilt's one-step problem, solved weight by weight. For a forecast a, the head's book h, our last book prev, a
// covariance S, risk prices riskHead and riskOwn, a price p of moving from the head and per-symbol cost prices, the
// answer x maximises
//   a.(x - h) - riskHead (S h).(x - h) - riskOwn / 2 (x - h).S(x - h) - p |x - h|_1 - trade cost - lambda |x|_1
// where a trade from prev costs costAway a unit when it leads away from the head's weight and costBack when it leads
// back toward it, lambda, the price of gross, is the smallest that brings |x|_1 within 1 (bisection), and what is left
// above 1 is scaled away at the end. No weight goes further than cap from the head's.

const SWEEPS = 30;
const BISECTIONS = 30;
const TOL = 1e-6;

// The value of b y - q/2 y^2 - sum_t (right_t (y - k_t)+ + left_t (k_t - y)+) at y.
function lineValue(b, q, kinks, left, right, y) {
  let v = b * y - 0.5 * q * y * y;
  for (let t = 0; t < 3; t++) v -= y > kinks[t] ? right[t] * (y - kinks[t]) : left[t] * (kinks[t] - y);
  return v;
}

const order = [0, 1, 2];

// The best point of that function over y, three kinks: a concave function, so the best of the stationary points
// clipped to each piece and the kinks themselves is the maximum. The kinks are taken in rising order, ties as given.
function bestOnLine(b, q, kinks, left, right) {
  order[0] = 0;
  order[1] = 1;
  order[2] = 2;
  for (let u = 1; u < 3; u++) {
    for (let v = u; v > 0 && kinks[order[v - 1]] - kinks[order[v]] > 0; v--) {
      const swap = order[v];
      order[v] = order[v - 1];
      order[v - 1] = swap;
    }
  }
  let best = kinks[order[0]];
  let bestValue = lineValue(b, q, kinks, left, right, best);
  for (let piece = 0; piece <= 3; piece++) {
    let slope = 0;
    for (let r = 0; r < 3; r++) slope += r < piece ? right[order[r]] : -left[order[r]];
    const lo = piece === 0 ? -Infinity : kinks[order[piece - 1]];
    const hi = piece === 3 ? Infinity : kinks[order[piece]];
    const y = Math.min(hi, Math.max(lo, (b - slope) / q));
    const v = lineValue(b, q, kinks, left, right, y);
    if (v > bestValue) {
      best = y;
      bestValue = v;
    }
  }
  return best;
}

const kinks = new Float64Array(3);
const left = new Float64Array(3);
const right = new Float64Array(3);
let diff = new Float64Array(8);

// Coordinate sweeps from x (changed in place) at a given price of gross.
function sweep(prob, x, lambda) {
  const a = prob.a;
  const h = prob.h;
  const prev = prob.prev;
  const S = prob.S;
  const riskOwn = prob.riskOwn;
  const linear = prob.linear;
  const costAway = prob.costAway;
  const costBack = prob.costBack;
  const cap = prob.cap;
  const n = x.length;
  const d = diff;
  for (let j = 0; j < n; j++) d[j] = x[j] - h[j];
  left[0] = prob.p;
  right[0] = prob.p;
  left[2] = lambda;
  right[2] = lambda;
  for (let it = 0; it < SWEEPS; it++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const row = S[i];
      let cross = 0;
      for (let j = 0; j < n; j++) if (j !== i) cross += row[j] * d[j];
      const q = riskOwn * row[i];
      const hi = h[i];
      const pi = prev[i];
      const b = a[i] - linear[i] - riskOwn * cross + q * hi;
      kinks[0] = hi;
      kinks[1] = pi;
      right[1] = pi >= hi ? costAway[i] : costBack[i];
      left[1] = pi <= hi ? costAway[i] : costBack[i];
      const y = Math.min(hi + cap, Math.max(hi - cap, bestOnLine(b, q, kinks, left, right)));
      moved = Math.max(moved, Math.abs(y - x[i]));
      x[i] = y;
      d[i] = y - hi;
    }
    if (moved <= TOL) break;
  }
}

function grossOf(x) {
  let acc = 0;
  for (let i = 0; i < x.length; i++) acc = acc + Math.abs(x[i]);
  return acc;
}

const copy = (from, to) => {
  for (let i = 0; i < from.length; i++) to[i] = from[i];
};

export function solveTilt(prob) {
  const { h, prev, S, riskHead } = prob;
  const n = h.length;
  const linear = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let j = 0; j < n; j++) acc = acc + S[i][j] * h[j];
    linear[i] = riskHead * acc;
  }
  prob.linear = linear;
  const x = prev.slice();
  if (diff.length < n) diff = new Float64Array(n);
  sweep(prob, x, 0);
  if (grossOf(x) > 1) {
    let lo = 0;
    let hi = 1e-3;
    const trial = x.slice();
    const atHi = x.slice();
    let haveHi = false;
    for (let k = 0; k < 40; k++) {
      copy(x, trial);
      sweep(prob, trial, hi);
      if (grossOf(trial) <= 1) {
        haveHi = true;
        break;
      }
      lo = hi;
      hi *= 2;
    }
    if (haveHi) copy(trial, atHi);
    for (let k = 0; k < BISECTIONS; k++) {
      const mid = 0.5 * (lo + hi);
      copy(x, trial);
      sweep(prob, trial, mid);
      if (grossOf(trial) > 1) lo = mid;
      else {
        hi = mid;
        haveHi = true;
        copy(trial, atHi);
      }
    }
    if (!haveHi) {
      copy(x, atHi);
      sweep(prob, atHi, hi);
    }
    copy(atHi, x);
  }
  const g = grossOf(x);
  if (g > 1) for (let i = 0; i < n; i++) x[i] /= g;
  return x;
}
