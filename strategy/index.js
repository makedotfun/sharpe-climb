// Volatility-scaled multi-horizon momentum with trend filter,
// cross-sectional ranking, inverse-volatility sizing and turnover control.
// Deterministic plain JavaScript; state lives in the closure.

const HORIZONS = [
  { bars: 24, weight: 0.25 },
  { bars: 72, weight: 0.4 },
  { bars: 168, weight: 0.35 },
];
const MAX_HISTORY = 400;
const VOL_WINDOW = 72;
const TARGET_GROSS = 0.9;
const MAX_WEIGHT = 0.45;

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

function grid(x) {
  return Math.round(x * 1e6) / 1e6;
}

function logReturn(series, bars) {
  const n = series.length;
  if (n <= bars) return null;
  const a = series[n - 1 - bars];
  const b = series[n - 1];
  if (!(a > 0) || !(b > 0)) return null;
  return Math.log(b / a);
}

function realisedVol(series) {
  const n = series.length;
  const start = Math.max(1, n - VOL_WINDOW);
  const rets = [];
  for (let i = start; i < n; i++) {
    if (series[i] > 0 && series[i - 1] > 0) {
      rets.push(Math.log(series[i] / series[i - 1]));
    }
  }
  if (rets.length < 8) return null;
  let mean = 0;
  for (const r of rets) mean += r;
  mean /= rets.length;
  let variance = 0;
  for (const r of rets) variance += (r - mean) * (r - mean);
  const vol = Math.sqrt(variance / rets.length);
  return vol > 1e-9 ? vol : null;
}

function scoreOf(series, vol) {
  let score = 0;
  let weightSum = 0;
  for (const h of HORIZONS) {
    const r = logReturn(series, h.bars);
    if (r === null) continue;
    const z = r / (vol * Math.sqrt(h.bars));
    score += h.weight * clamp(z, -3, 3);
    weightSum += h.weight;
  }
  if (weightSum === 0) return null;
  score /= weightSum;
  const weekly = logReturn(series, 168);
  if (weekly !== null && Math.sign(weekly) !== Math.sign(score)) {
    score *= 0.35;
  }
  return score;
}

const SYMBOLS = ['CBBTC', 'FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];

function collectSignals(hour, history, symbols) {
  const signals = new Map();
  for (const sym of symbols) {
    const bar = hour.bars[sym];
    if (!bar || !(bar.c > 0)) continue;
    if (!history.has(sym)) history.set(sym, []);
    const series = history.get(sym);
    series.push(bar.c);
    if (series.length > MAX_HISTORY) series.shift();
    const vol = realisedVol(series);
    if (vol === null) continue;
    const score = scoreOf(series, vol);
    if (score !== null) signals.set(sym, { score, vol });
  }
  return signals;
}

function targetWeights(signals) {
  let meanScore = 0;
  for (const s of signals.values()) meanScore += s.score;
  if (signals.size > 0) meanScore /= signals.size;
  const targets = new Map();
  let gross = 0;
  for (const entry of signals) {
    const sym = entry[0];
    const s = entry[1];
    const diff = s.score - meanScore;
    const relative = Math.abs(diff) < 0.4 ? 0 : diff;
    const size = clamp(0.01 / s.vol, 0.25, 2.5);
    const target = clamp((relative + 0.6) * 0.35 * size, -MAX_WEIGHT, MAX_WEIGHT);
    targets.set(sym, target);
    gross += Math.abs(target);
  }
  const scale = gross > 0 ? Math.min(1, TARGET_GROSS / gross) : 0;
  for (const entry of targets) targets.set(entry[0], entry[1] * scale);
  return targets;
}

function smooth(current, targets, symbols, barCount) {
  const weights = {};
  const step = barCount % 24 === 0 ? 0.5 : 0;
  for (const sym of symbols) {
    const prev = current.get(sym) || 0;
    const target = targets.get(sym) || 0;
    const next = prev + clamp(target - prev, -step, step);
    current.set(sym, next);
    weights[sym] = grid(clamp(next, -0.99, 0.99));
  }
  return weights;
}

export function createStrategy() {
  const history = new Map();
  const current = new Map();
  let barCount = 0;
  return {
    onBar(hour) {
      barCount++;
      const signals = collectSignals(hour, history, SYMBOLS);
      const targets = targetWeights(signals);
      return smooth(current, targets, SYMBOLS, barCount);
    },
  };
}
