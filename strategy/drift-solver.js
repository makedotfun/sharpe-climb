const SWEEPS = 30;
const BISECTIONS = 30;
const TOL = 1e-6;

function bestOnLine(b, q, k0, l0, r0, k1, l1, r1, k2, l2, r2) {
  if (k0 > k1) {
    let t = k0; k0 = k1; k1 = t;
    t = l0; l0 = l1; l1 = t;
    t = r0; r0 = r1; r1 = t;
  }
  if (k1 > k2) {
    let t = k1; k1 = k2; k2 = t;
    t = l1; l1 = l2; l2 = t;
    t = r1; r1 = r2; r2 = t;
    if (k0 > k1) {
      t = k0; k0 = k1; k1 = t;
      t = l0; l0 = l1; l1 = t;
      t = r0; r0 = r1; r1 = t;
    }
  }
  let pull = b + l0 + l1 + l2;
  const q0 = q * k0;
  if (pull <= q0) return pull / q;
  pull -= l0 + r0;
  if (pull <= q0) return k0;
  const q1 = q * k1;
  if (pull <= q1) return pull / q;
  pull -= l1 + r1;
  if (pull <= q1) return k1;
  const q2 = q * k2;
  if (pull <= q2) return pull / q;
  pull -= l2 + r2;
  return pull <= q2 ? k2 : pull / q;
}

let diff = new Float64Array(8);
let sdBuf = new Float64Array(8);
let linBuf = new Float64Array(8);
let triBuf = new Float64Array(8);
let hiBuf = new Float64Array(8);

function ensureBuf(n) {
  if (diff.length >= n) return;
  diff = new Float64Array(n);
  sdBuf = new Float64Array(n);
  linBuf = new Float64Array(n);
  triBuf = new Float64Array(n);
  hiBuf = new Float64Array(n);
}

function sweep(prob, x, lambda) {
  const { a, h, prev, S, riskOwn, linear, costAway, costBack, cap, p } = prob;
  const n = x.length;
  const d = diff, sd = sdBuf;
  for (let j = 0; j < n; j++) d[j] = x[j] - h[j];
  for (let i = 0; i < n; i++) {
    const row = S[i];
    let acc = 0;
    for (let j = 0; j < n; j++) acc += row[j] * d[j];
    sd[i] = acc;
  }
  for (let it = 0; it < SWEEPS; it++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const row = S[i], sii = row[i], q = riskOwn * sii;
      const hi = h[i], pi = prev[i], di = d[i];
      const cross = sd[i] - sii * di;
      const b = a[i] - linear[i] - riskOwn * cross + q * hi;
      const r1 = pi >= hi ? costAway[i] : costBack[i];
      const l1 = pi <= hi ? costAway[i] : costBack[i];
      const raw = bestOnLine(b, q, hi, p, p, pi, l1, r1, 0, lambda, lambda);
      const loCap = hi - cap, hiCap = hi + cap;
      const y = raw < loCap ? loCap : raw > hiCap ? hiCap : raw;
      const delta = y - x[i];
      if (delta !== 0) {
        const ad = delta < 0 ? -delta : delta;
        if (ad > moved) moved = ad;
        x[i] = y;
        d[i] = y - hi;
        for (let j = 0; j < n; j++) sd[j] += row[j] * delta;
      }
    }
    if (moved <= TOL) break;
  }
}

function grossOf(x) {
  let acc = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    acc += xi < 0 ? -xi : xi;
  }
  return acc;
}

function copy(from, to, n) {
  for (let i = 0; i < n; i++) to[i] = from[i];
}

export function solveTilt(prob) {
  const { h, prev, S, riskHead } = prob;
  const n = h.length;
  ensureBuf(n);
  for (let i = 0; i < n; i++) {
    const row = S[i];
    let acc = 0;
    for (let j = 0; j < n; j++) acc += row[j] * h[j];
    linBuf[i] = riskHead * acc;
  }
  prob.linear = linBuf;
  const x = prev.slice();
  sweep(prob, x, 0);
  if (grossOf(x) > 1) {
    let lo = 0, hi = 1e-3, haveHi = false;
    const trial = triBuf, atHi = hiBuf;
    for (let k = 0; k < 40; k++) {
      copy(x, trial, n);
      sweep(prob, trial, hi);
      if (grossOf(trial) <= 1) { haveHi = true; break; }
      lo = hi;
      hi *= 2;
    }
    if (haveHi) copy(trial, atHi, n);
    for (let k = 0; k < BISECTIONS; k++) {
      const mid = 0.5 * (lo + hi);
      copy(x, trial, n);
      sweep(prob, trial, mid);
      if (grossOf(trial) > 1) lo = mid;
      else { hi = mid; haveHi = true; copy(trial, atHi, n); }
    }
    if (!haveHi) {
      copy(x, atHi, n);
      sweep(prob, atHi, hi);
    }
    copy(atHi, x, n);
  }
  const g = grossOf(x);
  if (g > 1) for (let i = 0; i < n; i++) x[i] /= g;
  return x;
}
