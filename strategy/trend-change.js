// The sign of every score in the prefix changes. Conditional on fixed phase
// moments this changes the linear term, leaving precision and log determinant intact.
export function shift(mean, inverse, prefix) {
  const n = mean.length,
    next = Array(n);
  let log = 0;
  for (let i = 0; i < n; i++) {
    let z = mean[i];
    for (let j = 0; j < n; j++) z -= 2 * inverse[i * n + j] * prefix[j];
    next[i] = z;
    log -= prefix[i] * (mean[i] + z);
  }
  return { mean: next, log };
}

// Integrate an eight-dimensional Gaussian drift using the packed information matrix.
export function normal(score, info, tau) {
  const l = new Float64Array(36),
    z = new Float64Array(8),
    mean = new Float64Array(8);
  const unit = 1 / (tau * tau);
  let log = 0;
  for (let i = 0, r = 0; i < 8; r += ++i) {
    let t = score[i];
    for (let j = 0, a = 0; j <= i; a += ++j) {
      let v = info[r + j];
      for (let k = 0; k < j; k++) v -= l[r + k] * l[a + k];
      if (j < i) {
        l[r + j] = v / l[a + j];
        t -= l[r + j] * z[j];
      } else {
        const d = Math.sqrt(v + unit);
        l[r + i] = d;
        z[i] = t / d;
        log += 0.5 * z[i] ** 2 - Math.log(d * tau);
      }
    }
  }
  for (let i = 7; i >= 0; i--) {
    let t = z[i];
    for (let j = i + 1; j < 8; j++) t -= l[(j * (j + 1)) / 2 + i] * mean[j];
    mean[i] = t / l[(i * (i + 3)) / 2];
  }
  return { mean, log };
}
export function independent(prefix, info, score, all, tau, ref = normal(score, all, tau)) {
  const a = normal(prefix, info, tau),
    b = normal(
      score.map((v, i) => v - prefix[i]),
      all.map((v, i) => v - info[i]),
      tau,
    );
  return { mean: b.mean, log: a.log + b.log - ref.log };
}
export function scenarios(blocks, fits, none, own, zero) {
  const hours = blocks.reduce((s, b) => s + b.hours, 0),
    cuts = [];
  let n = 0,
    next = 96;
  for (const [j, b] of blocks.entries()) {
    n += b.hours;
    if (n >= next && n <= hours - 24) {
      cuts.push(j);
      next += 24;
    }
  }
  const nil = Array(8).fill(0),
    terms = [{ kind: 0, log: Math.log(zero) + none, mu: nil }];
  if (cuts.length)
    for (const kind of [1, 2]) terms.push({ kind, log: Math.log((zero * cuts.length) / 60) + none, mu: nil });
  for (const f of fits) {
    const log = Math.log(f.share) + f.evidence;
    const push = (kind, x) =>
      terms.push({ kind, log: log + x.log - (kind ? Math.log(60) : 0), mu: x.mean.map((v) => v * f.ahead) });
    push(0, { mean: f.mean, log: 0 });
    const score = new Float64Array(8),
      info = new Float64Array(36);
    const prefix = new Float64Array(8),
      past = new Float64Array(36);
    function add(i, a, b) {
      const x = blocks[i];
      for (let j = 0; j < 8; j++) a[j] += f.strength[i] * x.score[j];
      for (let j = 0; j < 36; j++) b[j] += f.square[i] * x.info[j];
    }
    for (let i = 0; i < blocks.length; i++) add(i, score, info);
    const ref = normal(score, info, f.tau);
    let start = 0;
    for (const end of cuts) {
      for (; start <= end; start++) add(start, prefix, past);
      push(1, shift(f.mean, f.inverse, prefix));
      push(2, independent(prefix, past, score, info, f.tau, ref));
    }
  }
  const mix = (type) => {
    let peak = -Infinity;
    const log = (t) =>
      !t.kind ? t.log : type === 3 ? t.log - Math.LN2 : t.kind === type ? t.log : -Infinity;
    for (const t of terms) peak = Math.max(peak, log(t));
    const sum = nil.slice(),
      mass = [0, 0, 0];
    let den = 0;
    for (const t of terms) {
      const w = Math.exp(log(t) - peak);
      den += w;
      mass[t.kind] += w;
      for (let i = 0; i < 8; i++) sum[i] += w * t.mu[i];
    }
    return { mu: sum.map((v, i) => (v * Math.sqrt(own[i] / 8760)) / den), prob: mass.map((v) => v / den) };
  };
  const b = mix(0);
  const change = (k) => {
    const r = mix(k);
    return { diff: r.mu.map((v, i) => v - b.mu[i]), prob: r.prob };
  };
  return { base: b.mu, flip: change(1), reset: change(2), both: change(3) };
}
export function modify(mu, q, k) {
  if (k === 'base') return mu;
  const code = k.split('-'),
    v = q[code[0]],
    p = v.prob[1] + v.prob[2];
  const factor = code[1] === 'half' ? 0.5 : code[1] === 'high' ? Math.max(0, (p - 0.25) / 0.75) : 1;
  const six = [0, 1, 3, 4, 6, 7];
  const mean = six.reduce((s, i) => s + v.diff[i], 0) / 6;
  return mu.map(
    (z, i) => z + (code[1] === 'all' ? v.diff[i] : six.includes(i) ? factor * (v.diff[i] - mean) : 0),
  );
}
