// When liquidity thins, defer small changes until depth returns or the
// difference to the desired position is large enough to justify execution.
import { SYMBOLS } from './universe.js';
import { barVariance } from './volatility.js';

const NORMAL_MOVE = 0.006;
const MIN_GROSS = 0.35;
const BUDGET = 0.72;

export function createRouter() {
  const variance = SYMBOLS.map(() => NORMAL_MOVE ** 2);
  const close = SYMBOLS.map(() => 0);
  const normal = SYMBOLS.map(() => 0);
  const penalty = SYMBOLS.map(() => 1);
  let submitted = null;

  function observe({ bars }) {
    for (const [i, symbol] of SYMBOLS.entries()) {
      const bar = bars[symbol];
      if (bar.filled) continue;
      const { o, h, l, c } = bar;
      const risk = barVariance(Math.log(o), Math.log(h), Math.log(l), Math.log(c), Math.log(close[i] || o));
      variance[i] += (risk - variance[i]) / 48;
      close[i] = c;

      // Series pool impacts add. Compare the current cost to a three-day
      // moving estimate for that same route, cancelling its fixed trade size.
      const impact = bar.c_depth.reduce((sum, d) => sum + 1 / d, 0);
      normal[i] = normal[i] ? normal[i] + (impact - normal[i]) / 72 : impact;
      penalty[i] = Math.min(2, Math.max(1, impact / normal[i]));
    }
  }

  function route(model) {
    const gross = model.reduce((sum, w) => sum + Math.abs(w), 0);
    const scale = Math.sqrt(BUDGET / Math.max(MIN_GROSS, gross));
    return model.map((w, i) => {
      // Weak inverse-volatility sizing keeps the forecaster's hedges close.
      const ratio = Math.min(2, Math.max(0.5, NORMAL_MOVE / Math.sqrt(variance[i])));
      const target = w * scale * ratio ** 0.1;
      if (!submitted) return target;
      const held = submitted[SYMBOLS[i]] || 0;
      return Math.abs(target - held) < 0.018 * penalty[i] ? held : target;
    });
  }

  function remember(weights) {
    submitted = { ...weights };
    return weights;
  }

  return { observe, route, remember };
}
