// A second estimate of own returns. Liquidity, candle width and the
// unexplained part of a price move all persist for different times.
import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt } = Math;
const N = SYMBOLS.length;
const vector = () => new Float64Array(N);
const clip = (v, width) => max(-width, min(width, v));
const ROBUST = 0.24;
const LEVEL = 0.000045;
const floorLog = (x) => 0.5 * log(max(1e-9, x));

function removeMean(values) {
  const mean = values.reduce((a, b) => a + b, 0) / N;
  for (let i = 0; i < N; i++) values[i] -= mean;
}

function median(values) {
  const sorted = values.slice().sort();
  return 0.5 * (sorted[N / 2 - 1] + sorted[N / 2]);
}

// A jump across pools is a change of liquidity for the whole market.
// Remove it before estimating each pool's displacement from its centre.
function poolDepths() {
  const last = vector(), diff = vector(), start = vector(), sum = vector(), level = vector();
  let shift = 0;
  return (t, bars) => {
    for (let i = 0; i < N; i++) {
      const b = bars[SYMBOLS[i]];
      diff[i] = t ? log(b.o_depth[0]) - last[i] : 0;
      last[i] = log(b.c_depth[0]);
    }
    const jump = median(diff);
    if (abs(jump) > 0.09) shift += jump;
    for (let i = 0; i < N; i++) {
      const value = last[i] - shift;
      if (!t) start[i] = value;
      sum[i] += value;
      const mid = (start[i] + value + 0.028 * (sum[i] - value - start[i])) / (2 + 0.028 * (t - 1));
      level[i] = clip((value - mid) / 0.14, 3.5);
    }
    return level;
  };
}

function dispersion(prior, noise) {
  const wide = vector(), body = vector(), tails = vector(), local = vector();
  const slow = prior.map((b, i) => log(0.68 * sqrt(noise[i] + LEVEL * b * b)));
  const reference = slow.slice(), pulse = vector();
  let activity = 0;
  function candle(i, bar, span, opening, range) {
    const joint = 0.55 * range + 0.12 * span + 0.33 * opening;
    wide[i] = bar.filled ? 0 : clip(floorLog(joint) - slow[i], 1.7);
    body[i] = bar.filled ? 0 : clip(floorLog(range) - reference[i], 1.7);
    tails[i] = bar.filled ? 0 : clip(floorLog(0.47 * range + 0.53 * opening) - slow[i], 1.7);
  }
  function update(t, variance) {
    activity += 0.25 * (median(wide) - activity);
    removeMean(wide);
    removeMean(body);
    removeMean(tails);
    for (let i = 0; i < N; i++) {
      slow[i] += wide[i] / min(140, 40 + t);
      reference[i] += body[i] / min(140, 40 + t);
      const now = 0.56 * body[i] + 0.12 * wide[i] + 0.32 * tails[i];
      pulse[i] += 0.19 * (now - pulse[i]);
      const shock = clip(1.1 * pulse[i] + 0.5 * now + 0.2 * activity, 1.6);
      local[i] = max(variance[i], 0.15 * noise[i]) * exp(shock);
    }
  }
  return { candle, update, pulse, local };
}

// Refit a common move, progressively reducing the influence of outliers.
function fit(moves, drift, beta, variance, market) {
  let common = 0, precision = 0;
  for (let k = 0; k < 3; k++) {
    let sum = 0;
    precision = 1 / market;
    for (let i = 0; i < N; i++) {
      const innovation = moves[i] - drift[i];
      const error = innovation - beta[i] * common;
      const weight = beta[i] / (variance[i] + (k ? ROBUST * error * error : 0));
      sum += weight * innovation;
      precision += weight * beta[i];
    }
    common = sum / precision;
  }
  return { common, precision };
}

export function createSignal(prior, noise) {
  const width = dispersion(prior, noise), depths = poolDepths();
  const { local, pulse } = width;
  const variance = noise.slice(), recent = noise.slice();
  const beta = prior.slice(), cross = prior.map((b) => b * LEVEL);
  const history = vector(), drift = vector(), surge = vector(), moves = vector();
  let t = 0, market = LEVEL;
  function observe(bars) {
    const depth = depths(t, bars);
    width.update(t, variance);
    const { common, precision } = fit(moves, drift, beta, local, market);
    const pace = 1 / min(230, t + 70);
    market += pace * (min(common * common, 12 * market) + 1 / precision - market);
    for (let i = 0; i < N; i++) {
      const surprise = moves[i] - beta[i] * common - drift[i];
      const reading = min(surprise * surprise + beta[i] * beta[i] / precision, 12 * variance[i]);
      recent[i] += 0.155 * (reading - recent[i]);
      surge[i] = clip(log(recent[i] / variance[i]) + 0.5, 1.5);
      variance[i] += pace * (reading - variance[i]);
      cross[i] += pace * (clip(common * moves[i], 14 * market) - cross[i]);
      beta[i] = prior[i] + clip(0.64 * (cross[i] / market - prior[i]), 0.35);
      const z = surprise / sqrt(local[i]);
      history[i] = 0.97 * history[i] + z / (0.84 + 0.26 * z * z) * sqrt(noise[i] / local[i]);
      const spread = sqrt(sqrt(variance[i]) * sqrt(noise[i]));
      drift[i] = spread * (0.095 * depth[i] - 0.185 * pulse[i] + 0.039 * history[i]);
    }
    t++;
  }
  return { moves, candle: width.candle, observe, drift, pulse, surge };
}
