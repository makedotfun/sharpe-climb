// Portfolio optimizer and small dense linear solver.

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

function coordRhs(w, i, mu, cov, wPrev, gamma, l2) {
  let b = mu[i] + l2 * gamma * cov[i][i] * wPrev[i];
  for (let j = 0; j < w.length; j++) {
    if (j !== i) b -= gamma * cov[i][j] * (w[j] + l2 * (w[j] - wPrev[j]));
  }
  return b;
}

function exactCoordStep(w, i, mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2, lam) {
  const w0 = wPrev[i];
  const a = (1 + l2) * gamma * cov[i][i];
  if (a <= 1e-12) return;
  const b = coordRhs(w, i, mu, cov, wPrev, gamma, l2);
  const c = costMult * kappa[i];
  let bestX = w0;
  let bestObj = 0.5 * a * w0 * w0 - b * w0 + lam * Math.abs(w0);
  const candidates = [0, (b - c - lam) / a, (b + c - lam) / a, (b - c + lam) / a, (b + c + lam) / a];
  for (let k = 0; k < candidates.length; k++) {
    const xc = Math.max(-maxGross, Math.min(maxGross, candidates[k]));
    const obj = 0.5 * a * xc * xc - b * xc + c * Math.abs(xc - w0) + lam * Math.abs(xc);
    if (obj < bestObj) {
      bestObj = obj;
      bestX = xc;
    }
  }
  w[i] = bestX;
}

function solveDualAtLam(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter, l2Exit, lam, init, iters) {
  const n = mu.length;
  const w = init.slice();
  // Sweep until the book stops moving: a fixed sweep count leaves solver noise of the same order as
  // the cost band in the weights, which the market then charges for as if it were signal. The tolerance
  // is far below the micro-weight grid the book is quoted on, so what remains is the QP's own answer.
  for (let iter = 0; iter < iters; iter++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const before = w[i];
      const l2 = Math.abs(w[i]) < Math.abs(wPrev[i]) ? l2Exit : l2Enter;
      exactCoordStep(w, i, mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2, lam);
      moved = Math.max(moved, Math.abs(w[i] - before));
    }
    if (moved < 1e-13) break;
  }
  let gross = 0;
  for (let i = 0; i < n; i++) gross += Math.abs(w[i]);
  return { w, gross };
}

function finish(w, outBuf) {
  if (!outBuf) return w;
  for (let i = 0; i < w.length; i++) outBuf[i] = w[i];
  return outBuf;
}

/** Solve the L1-cost + asymmetric L2-damped QP under ||w||_1 <= maxGross, pricing the gross limit by its
 * shadow price. Proportional rescaling after coordinate steps would distort the relative weights those
 * steps chose and break the cost band's optimality, so both sleeves use this exact form. */
// Every gross-price solve starts from the held book, not from wherever the bisection last landed:
// with asymmetric damping the coordinate descent is path-dependent, and the answer should not depend
// on the order the dual prices happened to be probed in. The price bisection runs long enough that
// its remaining interval is negligible next to the cost band.
export function solveL1QPExact(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter = 0, l2Exit = l2Enter, outBuf) {
  const r0 = solveDualAtLam(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter, l2Exit, 0, wPrev, 600);
  if (r0.gross <= maxGross + 1e-7) return finish(r0.w, outBuf);
  let lo = 0;
  let hi = 0.002;
  let rHi = solveDualAtLam(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter, l2Exit, hi, wPrev, 600);
  for (let k = 0; k < 10 && rHi.gross > maxGross; k++) {
    hi *= 2.5;
    rHi = solveDualAtLam(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter, l2Exit, hi, wPrev, 600);
  }
  let bestW = rHi.w;
  for (let k = 0; k < 28; k++) {
    const mid = 0.5 * (lo + hi);
    const rm = solveDualAtLam(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter, l2Exit, mid, wPrev, 600);
    if (rm.gross > maxGross) lo = mid;
    else {
      hi = mid;
      bestW = rm.w;
    }
  }
  return finish(solveDualAtLam(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter, l2Exit, hi, wPrev, 600).w, outBuf);
}

/** The primary and anchor sleeves' entry point: the exact solver above. */
export function solveL1QP(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter = 0, l2Exit = l2Enter, outBuf) {
  return solveL1QPExact(mu, cov, kappa, wPrev, gamma, costMult, maxGross, l2Enter, l2Exit, outBuf);
}
