// Cost-aware overlay on the reference weights. Keep the upstream optimizer's
// holdings separate so that its own estimate of turnover remains unchanged.
import { SYMBOLS } from './universe.js';

const CORE = 0.95;
const BUDGET = 0.11;
const GRID = 1e6;
const l1 = a => a.reduce((sum, x) => sum + Math.abs(x), 0);

// For a fixed price of market risk the coordinates separate. Project the
// position that would cancel the core trade onto the cost band. Exposure
// decreases with the price, so bisection solves their scalar coupling.
function clear(rows, penalty) {
  let lo = -0.01;
  let hi = 0.01;
  const target = new Array(rows.length);
  for (let k = 0; k < 18; k++) {
    const price = (lo + hi) / 2;
    let exposure = 0;
    for (let i = 0; i < rows.length; i++) {
      const { alpha, beta, band, scale, passive } = rows[i];
      const edge = alpha - beta * price;
      const lower = (edge - band) / scale;
      const upper = (edge + band) / scale;
      target[i] = Math.max(lower, Math.min(upper, passive));
      exposure += beta * target[i];
    }
    if (penalty * exposure > price) lo = price;
    else hi = price;
  }
  return target;
}

function weights(values) {
  const scale = Math.max(1, l1(values));
  const result = {};
  values.forEach((value, i) => {
    const ticks = Math.trunc((value / scale) * GRID);
    if (ticks) result[SYMBOLS[i]] = ticks / GRID;
  });
  return result;
}

export function createNetting(flow) {
  const smooth = SYMBOLS.map(() => 0);
  let previous = null;
  let sleeve = SYMBOLS.map(() => 0);

  return (reference, costs) => {
    const core = SYMBOLS.map(s => reference[s] || 0);
    const coreBeta = core.reduce((sum, weight, i) => sum + weight * flow.beta[i], 0);
    const marketCredit = 15 * flow.marketVariance() * coreBeta;
    const rows = core.map((weight, i) => {
      const variance = Math.max(1e-12, flow.own[i]);
      smooth[i] = 0.84 * smooth[i] + 0.16 * flow.drift[i];
      return {
        alpha: smooth[i] + marketCredit * flow.beta[i] - 120 * variance * weight,
        beta: flow.beta[i],
        band: costs[i] / 17,
        scale: 0.05 * (variance / 0.000016) ** 0.9,
        passive: sleeve[i] + (previous ? CORE * (previous[i] - weight) : 0),
      };
    });
    const wanted = clear(rows, 400 * flow.marketVariance());
    const fraction = BUDGET / Math.max(BUDGET, l1(wanted));
    sleeve = wanted.map(value => value * fraction);
    previous = core;
    return weights(core.map((value, i) => CORE * value + sleeve[i]));
  };
}
