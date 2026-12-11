// L1-cost-penalized mean-variance portfolio optimizer with gross cap via exact coordinate descent.

const ITERS = 30;

function projectGross(w, maxGross) {
  let gross = 0;
  for (let i = 0; i < w.length; i++) gross += Math.abs(w[i]);
  if (gross > maxGross && gross > 0) {
    const s = maxGross / gross;
    for (let i = 0; i < w.length; i++) w[i] *= s;
  }
}

function softThresholdStep(w, i, mu, cov, kappa, wPrev, gamma, costMult, maxGross) {
  const a = gamma * cov[i][i];
  if (a <= 1e-12) return;
  let b = mu[i];
  for (let j = 0; j < w.length; j++) {
    if (j !== i) b -= gamma * cov[i][j] * w[j];
  }
  const c = costMult * kappa[i];
  const w0 = wPrev[i];
  const grad = a * w0 - b;
  let wi = w0;
  if (grad > c) wi = (b + c) / a;
  else if (grad < -c) wi = (b - c) / a;
  w[i] = Math.max(-maxGross, Math.min(maxGross, wi));
}

/**
 * Solve max_w mu'w - 0.5*gamma*w'Cov*w - costMult*sum_i(kappa_i |w_i - wPrev_i|)
 * subject to sum_i |w_i| <= maxGross, via exact coordinate descent.
 */
export function solveL1QP(mu, cov, kappa, wPrev, gamma, costMult, maxGross) {
  const w = wPrev.slice();
  const n = mu.length;
  for (let iter = 0; iter < ITERS; iter++) {
    for (let i = 0; i < n; i++) {
      softThresholdStep(w, i, mu, cov, kappa, wPrev, gamma, costMult, maxGross);
    }
    projectGross(w, maxGross);
  }
  return w;
}
