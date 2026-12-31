// Causal Student-t exponentially-weighted idiosyncratic OU drift estimator with online predictive Bayes-factor gating.
import { SYMBOLS } from './universe.js';

const { exp, max, min } = Math;
const M = SYMBOLS.length;
const NU = 8;
const INFORMATION = (NU + 1) / (NU + 3);
const YEAR = 8760;
const LAMBDA = 0.035; // ~20h decay half-life
const DECAY = exp(-LAMBDA);
const TAU_SQ = 64;
const WARM = 48; // hours before accumulating predictive evidence
const PRIOR_ODDS = 4; // require positive causal evidence before trusting fast OU drift

/** Causal exponentially-weighted Student-t posterior mean of hourly idiosyncratic drifts, gated by online predictive evidence. */
export function ouDriftAhead(vol) {
  const { n, r, iv, mv, beta, own, ok } = vol;
  const score = new Float64Array(M);
  const info = new Float64Array(M);
  const priorPrec = own.map((x) => YEAR / (TAU_SQ * x));
  let llr = 0;

  for (let t = 0; t < n; t++) {
    const row = t * M;
    if (ok[t]) {
      let num = 0;
      let den = 1 / mv[t];
      for (let i = 0; i < M; i++) {
        const w = beta[i] / iv[row + i];
        num += w * r[row + i];
        den += w * beta[i];
      }
      const f = num / den;
      for (let i = 0; i < M; i++) {
        const v = iv[row + i];
        const e = r[row + i] - beta[i] * f;
        if (t >= WARM) {
          const pred = score[i] / (info[i] + priorPrec[i]);
          const wt0 = (NU + 1) / (NU + (e * e) / v);
          llr += (wt0 * e * pred - 0.5 * INFORMATION * pred * pred) / v;
        }
        const wt = (NU + 1) / (NU + (e * e) / v);
        score[i] = DECAY * score[i] + (wt * e) / v;
        info[i] = DECAY * info[i] + INFORMATION / v;
      }
    } else {
      for (let i = 0; i < M; i++) {
        score[i] *= DECAY;
        info[i] *= DECAY;
      }
    }
  }

  const gate = 1 / (1 + PRIOR_ODDS * exp(-max(-30, min(30, llr))));
  const mu = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    mu[i] = (gate * score[i]) / (info[i] + priorPrec[i]);
  }
  return mu;
}
