// Portfolio optimizer and small dense linear solver.

const ITERS = 30;
const EPS = 1e-18;

function pivotRow(aug, col, n) {
  let best = col;
  let maxVal = Math.abs(aug[col][col]);
  for (let k = col + 1; k < n; k++) {
    const val = Math.abs(aug[k][col]);
    if (val > maxVal) {
      maxVal = val;
      best = k;
    }
  }
  return best;
}

/** Solve A * x = b for small square matrices via partial-pivoting Gaussian elimination. */
export function solveLinear(mat, rhs, augBuf, outBuf) {
  const n = rhs.length;
  const aug = augBuf ?? Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (let i = 0; i < n; i++) {
    const row = mat[i];
    const dst = aug[i];
    for (let j = 0; j < n; j++) dst[j] = row[j];
    dst[n] = rhs[i];
  }
  for (let i = 0; i < n; i++) {
    const p = pivotRow(aug, i, n);
    if (p !== i) {
      const tmp = aug[i];
      aug[i] = aug[p];
      aug[p] = tmp;
    }
    const diag = aug[i][i];
    if (Math.abs(diag) < EPS) continue;
    for (let k = i + 1; k < n; k++) {
      const f = aug[k][i] / diag;
      for (let j = i; j <= n; j++) aug[k][j] -= f * aug[i][j];
    }
  }
  const x = outBuf ?? new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = aug[i][n];
    for (let j = i + 1; j < n; j++) sum -= aug[i][j] * x[j];
    x[i] = Math.abs(aug[i][i]) > EPS ? sum / aug[i][i] : 0;
  }
  return x;
}

function projectGross(w, maxGross) {
  let gross = 0;
  for (let i = 0; i < w.length; i++) gross += Math.abs(w[i]);
  if (gross > maxGross && gross > 0) {
    const s = maxGross / gross;
    for (let i = 0; i < w.length; i++) w[i] *= s;
  }
}

function coordStep(w, i, mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2) {
  const a = (1 + l2) * gamma * cov[i][i];
  if (a <= 1e-12) return;
  let b = mu[i] + l2 * gamma * cov[i][i] * wPrev[i];
  for (let j = 0; j < w.length; j++) {
    if (j !== i) b -= gamma * cov[i][j] * (w[j] + l2 * (w[j] - wPrev[j]));
  }
  const c = costMult * kappa[i];
  const w0 = wPrev[i];
  const grad = a * w0 - b;
  let wi = w0;
  if (grad > c) wi = (b + c) / a;
  else if (grad < -c) wi = (b - c) / a;
  w[i] = Math.max(-maxGross, Math.min(maxGross, wi));
}

/** Solve cost-aware portfolio optimization with transition damping and leverage cap. */
export function solveL1QP(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter = 0, l2Exit = l2Enter, outBuf) {
  const n = mu.length;
  const w = outBuf ?? new Array(n);
  for (let i = 0; i < n; i++) w[i] = wPrev[i];
  for (let iter = 0; iter < ITERS; iter++) {
    for (let i = 0; i < n; i++) {
      const l2 = Math.abs(w[i]) < Math.abs(wPrev[i]) ? l2Exit : l2Enter;
      coordStep(w, i, mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2);
    }
    projectGross(w, maxGross);
  }
  return w;
}
