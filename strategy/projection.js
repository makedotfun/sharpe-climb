// Allocate only the component of the flow forecast orthogonal to the market.
// The projection acts on the desired change before execution costs and rounding.
import { SYMBOLS } from './universe.js';

const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const gross = a => a.reduce((sum, v) => sum + Math.abs(v), 0);
const GRID = 1e6;
const MAX_TILT = 0.135;
const SIGNAL_FLOOR = 0.006; // avoid scaling a weak cross-section to full size

function neutralTarget(flow, mean, core, precision) {
  const beta = flow.beta;
  const direction = precision.map((p, i) => p * beta[i]);
  const score = precision.map((p, i) => p * (mean[i] - 85 * flow.own[i] * core[i]));
  const loading = dot(score, beta) / dot(direction, beta);
  const residual = score.map((v, i) => v - loading * direction[i]);
  const scale = MAX_TILT / Math.max(SIGNAL_FLOOR, gross(residual));
  return core.map((v, i) => 0.95 * v + scale * residual[i]);
}

export function createProjection(flow) {
  const mean = SYMBOLS.map(() => 0);
  // Keep the band filter's state separate from final gross normalization.
  const filtered = SYMBOLS.map(() => 0);
  return (reference, costs) => {
    const core = SYMBOLS.map(s => reference[s] || 0);
    const precision = core.map((_, i) => Math.sqrt(0.000015 / Math.max(1e-12, flow.own[i])));
    for (let i = 0; i < core.length; i++) {
      mean[i] = 0.84 * mean[i] + 0.16 * flow.drift[i];
    }
    const target = neutralTarget(flow, mean, core, precision);
    for (let i = 0; i < target.length; i++) {
      const width = 1.2 * costs[i] * precision[i];
      filtered[i] = Math.min(target[i] + width, Math.max(target[i] - width, filtered[i]));
    }
    const denominator = Math.max(1, gross(filtered));
    const result = {};
    filtered.forEach((value, i) => {
      const ticks = Math.trunc(value * GRID / denominator);
      if (ticks) result[SYMBOLS[i]] = ticks / GRID;
    });
    return result;
  };
}
