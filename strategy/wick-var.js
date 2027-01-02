// Combined variance-pricing signals fed into the refine optimizer (not a terminal tilt):
// 1) Wick/range excess vs its slow EMA, cross-sectionally demeaned: wide-wick names are
//    priced as higher idiosyncratic variance and sized down by the optimizer.
// 2) Depth withdrawal: EMA of log(close depth / open depth), demeaned; names losing
//    pool depth are priced as higher variance (liquidity vacuum ahead).
// 3) 24h market drift x fixed beta into expected return D.
import { SYMBOLS } from './universe.js';
const BETA = [0.54, 1.49, 0.85, 1.14, 1.2, 0.86, 0.69, 1.23];
const clip = (x, a, b) => (x < a ? a : x > b ? b : x);
export function createSignal() {
  const M = SYMBOLS.length;
  const last = new Array(M).fill(null);
  const emaW = new Array(M).fill(null);
  const emaDep = new Array(M).fill(0);
  const hist = [];
  const sig = new Float64Array(M);
  const mu = new Float64Array(M);
  return {
    sig,
    mu,
    observe(hour) {
      let m = 0;
      const wick = [];
      const dep = [];
      for (let i = 0; i < M; i++) {
        const bar = hour.bars[SYMBOLS[i]];
        const lo = Math.log(bar.o), lh = Math.log(bar.h), ll = Math.log(bar.l), lc = Math.log(bar.c);
        if (last[i] !== null) m += (lc - last[i]) / M;
        last[i] = lc;
        const w = lh - Math.max(lo, lc) + Math.min(lo, lc) - ll + (lh - ll);
        emaW[i] = emaW[i] === null ? w : 0.99 * emaW[i] + 0.01 * w;
        wick.push(w - emaW[i]);
        const d = Math.log(bar.c_depth[0] / bar.o_depth[0]);
        emaDep[i] = 0.95 * emaDep[i] + 0.05 * d;
        dep.push(emaDep[i]);
      }
      hist.push(m);
      if (hist.length > 48) hist.shift();
      const wMean = wick.reduce((s, v) => s + v, 0) / M;
      const dMean = dep.reduce((s, v) => s + v, 0) / M;
      const mv = clip(hist.slice(-24).reduce((s, x) => s + x, 0) * 4, -1, 1);
      for (let i = 0; i < M; i++) {
        sig[i] = 5 * clip((wick[i] - wMean) * 4, -1, 1) + clip(-(dep[i] - dMean) * 30, -1, 1);
        mu[i] = 0.03 * mv * BETA[i];
      }
    },
  };
}
