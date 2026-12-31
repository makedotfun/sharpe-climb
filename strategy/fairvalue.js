// Fair-value reversion, the third learnable pattern: each symbol's own log price (market taken out) may be pulled
// back toward a slowly moving fair value over days, or not at all on this path. The pull speed is weighed by the
// likelihood of every hour, pooled over symbols, against no pull at all -- the same evidence weighting pair.js
// gives the JITOSOL-SOL spread, generalised to all eight symbols. Each symbol keeps its own constant drift with
// a prior, profiled out rather than demeaned (demeaning a persistent level invents reversion). The fair value is
// read as a slow average of the own log price, whose lag under a drift is put back in the forecast.
import { SYMBOLS } from './universe.js';

const { exp, max, sqrt, LN2 } = Math;
const M = SYMBOLS.length;
const NU = 8; // degrees of freedom of the shocks
const INFORMATION = (NU + 1) / (NU + 3);
const YEAR = 8760;
const FAIR_HL = 240; // hours: half-life of the fair-value average
const BURN = 168; // hours before the deviation is read
const AHEAD = 200; // hours over which the expected move is averaged
const NONE = 0.5; // share of paths with no fair-value pull
const HALF_LIVES = [36, 72, 144, 288]; // pull half-lives weighed, sharing the rest
const DRIFT_TAU = 6; // annual drift prior per unit of own volatility
const FV_SCALE = 1.15;
const CAP_TAU = 2; // cap on the pull, in annual drift units of own volatility

/** Expected hourly own move from fair-value reversion, per symbol; near zero where the path shows no pull. */
export function fairValueMove({ n, r, iv, mv, beta, own, ok }) {
  const move = new Float64Array(M);
  if (n <= BURN + 24) return move;
  const alpha = 1 - exp(-LN2 / FAIR_HL), lag = FAIR_HL / LN2;
  const level = new Float64Array(M), fair = new Float64Array(M), dev = new Float64Array(M);
  const devLag = new Float64Array(n * M), resid = new Float64Array(n * M), variance = new Float64Array(n * M);
  for (let t = 0; t < n; t++) {
    const row = t * M;
    devLag.set(dev, row);
    for (let i = 0; i < M; i++) {
      let num = 0, den = 1 / mv[t];
      for (let j = 0; j < M; j++) {
        if (j === i) continue;
        num += beta[j] * r[row + j] / iv[row + j];
        den += beta[j] * beta[j] / iv[row + j];
      }
      resid[row + i] = r[row + i] - beta[i] * num / den;
      variance[row + i] = iv[row + i] + beta[i] * beta[i] / den;
      level[i] += resid[row + i];
      fair[i] = t === 0 ? level[i] : fair[i] + alpha * (level[i] - fair[i]);
      dev[i] = level[i] - fair[i];
    }
  }
  // Score and information sums per symbol for "resid = constant - theta * deviation".
  const q = Array.from({ length: M }, () => ({ su: 0, sd: 0, iuu: 0, iud: 0, idd: 0 }));
  for (let t = BURN; t < n; t++) {
    if (!ok[t]) continue;
    const row = t * M;
    for (let i = 0; i < M; i++) {
      if (i === 2 || i === 5) continue;
      const u = -devLag[row + i], e = resid[row + i], s2 = variance[row + i];
      const score = (NU + 1) / (NU + e * e / s2) * e / s2, w = INFORMATION / s2;
      q[i].su += score * u;
      q[i].sd += score;
      q[i].iuu += w * u * u;
      q[i].iud += w * u;
      q[i].idd += w;
    }
  }
  const fits = HALF_LIVES.map((half, hi) => {
    const theta = 1 - 2 ** (-1 / half);
    let logLik = 0;
    const constant = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const unit = sqrt(own[i] / YEAR);
      const spread = (DRIFT_TAU * unit * (1 + theta * lag)) ** 2;
      const precision = q[i].idd + 1 / spread, h = q[i].sd - theta * q[i].iud;
      constant[i] = h / precision;
      const spread0 = (DRIFT_TAU * unit) ** 2, precision0 = q[i].idd + 1 / spread0;
      logLik += theta * q[i].su - 0.5 * theta * theta * q[i].iuu
        + 0.5 * h * h / precision - 0.5 * Math.log(1 + spread * q[i].idd)
        - 0.5 * q[i].sd * q[i].sd / precision0 + 0.5 * Math.log(1 + spread0 * q[i].idd);
    }
    return { theta, constant, share: (1 - NONE) * [1, 1, 2, 2][hi] / 6, logLik };
  });
  const top = max(0, ...fits.map((f) => f.logLik));
  let all = NONE * exp(-top);
  for (const f of fits) { f.w = f.share * exp(f.logLik - top); all += f.w; }
  for (let i = 0; i < M; i++) {
    let sum = 0;
    for (const f of fits) {
      const drift = f.constant[i] / (1 + f.theta * lag);
      const devUse = (i === 2 || i === 5) ? 0.5 * (dev[2] + dev[5]) : dev[i];
      const pull = -f.theta * (devUse - drift * lag);
      sum += f.w * pull * (1 - exp(-f.theta * AHEAD)) / (f.theta * AHEAD);
    }
    const cap = CAP_TAU * sqrt(own[i] / YEAR);
    move[i] = Math.max(-cap, Math.min(cap, FV_SCALE * sum / all * ((i === 2 || i === 5) ? 1.5 : 1)));
  }
  return move;
}
