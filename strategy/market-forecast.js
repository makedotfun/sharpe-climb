import { SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const YEAR = 8760;
const KEEP = 2 ** (-1 / 336);
const PRIOR = [[0, 0.65], [2, 0.18], [4, 0.13], [7, 0.04]];

/** Estimate the common factor's persistent drift from closed bars. */
export function marketForecast(vol) {
  let score = 0, precision = 0;
  for (let t = 0; t < vol.n; t++) {
    if (!vol.ok[t]) continue;
    const row = t * M;
    let num = 0, den = 0;
    for (let i = 0; i < M; i++) {
      const w = vol.beta[i] / vol.iv[row + i];
      num += w * vol.r[row + i];
      den += w * vol.beta[i];
    }
    const f = num / den, variance = vol.mv[t] + 1 / den;
    const robust = 9 / (8 + f * f / variance), a = vol.stress[t] ? 0.2 : 1;
    const w = robust / variance;
    score = KEEP * score + a * w * f;
    precision = KEEP * precision + a * a * w;
  }
  const fits = PRIOR.map(([strength, prior]) => {
    const v = strength * strength * vol.market / YEAR, d = 1 + v * precision;
    const mean = v * score / d;
    return { mean, logWeight: Math.log(prior) + 0.5 * score * mean - 0.5 * Math.log(d) };
  });
  const top = Math.max(...fits.map(f => f.logWeight));
  let total = 0, sum = 0;
  for (const { mean, logWeight } of fits) {
    const weight = Math.exp(logWeight - top);
    total += weight;
    sum += weight * mean;
  }
  return sum / total * (vol.stress[vol.n - 1] ? 0.2 : 1);
}
