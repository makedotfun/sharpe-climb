// Reconcile several forecasts on the finished book. The new model owns its
// holdings and never changes the internal history of the reference.
import { cheapest, distance, grossOf, settle } from './descent.js';
import { createSignal } from './relative-signal.js';
import { SYMBOLS } from './universe.js';

const { exp, log, max, min, sign, sqrt, tanh, trunc } = Math;
const N = SYMBOLS.length;
const GRID = 1e6;
const WINDOW = 504;
const HORIZON = 13;
const WHOLE = 135;
const TRACKING = 50;
const FACTOR = 0.65;
const IMPACT = 95;
const HEDGE = 0.09;
const RATE = 0.00157;
const HISTORY = 60;
const AIM = 0.091;
// Guard rail for a single path. The rule limits the mean over all
// paths to 0.10. The controller aims for 0.091 across differing paths.
const PER_HOUR = 0.14;
const EARLY_RATE = 0.142;
const ADVANCE = 3;
const REPAY = 336; // two weeks in hours
const STEP = 0.35;
const vector = () => new Float64Array(N);

const BASE = [0.00596, 0.01339, 0.00652, 0.01294, 0.01182, 0.00695, 0.00608, 0.01056].map((s) => s * s);
const LOADING = [0.54, 1.49, 0.85, 1.14, 1.2, 0.86, 0.69, 1.23];
const NOISE = [0.0033, 0.006, 0.0022, 0.0062, 0.0067, 0.00215, 0.00265, 0.005].map((s) => s * s);
const PRECISION = LOADING.reduce((sum, b, i) => sum + b * b / NOISE[i], 0);
const UPDATE = 1 - exp(-1 / 11);
const clip = (x, width) => max(-width, min(width, x));
const surprise = (x) => clip(0.5 * log(0.05 + x), 1.6);

// Measure the opening gap and two estimates of the intrabar variance
// against slow, clipped levels. A carried bar gives no new surprise.
function candle(i, bar, previous, slow, ranges, signal) {
  const high = log(bar.h / bar.o), low = log(bar.l / bar.o), end = log(bar.c / bar.o);
  const gap = previous ? log(bar.o / previous) - log(bar.c / previous) / 12 : 0;
  const opening = 13.09 * gap * gap;
  const span = max(0, high * (high - end) + low * (low - end)) / 0.5566;
  const joint = 0.8 * span + 0.2 * opening;
  const range = 0.5 * (high - low) ** 2 - 0.386 * end * end;
  signal.moves[i] = previous ? log(bar.c / previous) : 0;
  signal.candle(i, bar, span, opening, range);
  const score = 0.33 * (surprise(joint / slow[i]) + surprise(opening / slow[i])) + 0.34 * surprise(range / ranges[i]);
  slow[i] += (min(joint, 12 * BASE[i]) - slow[i]) / 144;
  ranges[i] += (min(range, 12 * BASE[i]) - ranges[i]) / 144;
  return bar.filled ? 0 : score;
}

// Regress open returns on a fixed precision-weighted market portfolio.
// We only need each diagonal and its covariance with that portfolio.
// A small correction reduces the loading of noisy constituents.
function createReadings() {
  const lastOpen = vector(), lastClose = vector(), moves = vector(), raw = vector();
  const slow = BASE.slice(), ranges = BASE.slice();
  const variance = LOADING.map((b, i) => 0.000045 * b * b + NOISE[i]);
  let scale = 0.000045 + 1 / PRECISION, elapsed = 0;
  const cross = LOADING.map((b) => scale * b);
  const reading = { signal: createSignal(LOADING, NOISE), market: 0, beta: vector(), pulse: vector() };
  function observe(hour) {
    let level = 0, total = 0;
    for (let i = 0; i < N; i++) {
      const bar = hour.bars[SYMBOLS[i]];
      raw[i] = candle(i, bar, lastClose[i], slow, ranges, reading.signal);
      total += raw[i];
      moves[i] = elapsed ? clip(bar.o / lastOpen[i] - 1, 3.8 * sqrt(variance[i])) : 0;
      level += LOADING[i] * moves[i] / NOISE[i];
      lastOpen[i] = bar.o;
      lastClose[i] = bar.c;
    }
    reading.signal.observe(hour.bars);
    const market = level / PRECISION, rate = elapsed ? 1 / min(168, elapsed + 72) : 0;
    reading.market += 0.025 * (clip(market, 0.012) - reading.market);
    scale += rate * (market * market - scale);
    for (let i = 0; i < N; i++) {
      reading.pulse[i] += UPDATE * (raw[i] - total / N - reading.pulse[i]);
      variance[i] += rate * (moves[i] * moves[i] - variance[i]);
      cross[i] += rate * (moves[i] * market - cross[i]);
      reading.beta[i] = cross[i] / scale - 0.07 * NOISE[i] / variance[i];
    }
    elapsed++;
  }
  return { observe, reading };
}

// Mix the model covariance with historical estimates. Tracking risk
// depends more heavily on the historical estimates than position risk.
// The diagonal impact term penalises large jumps from our own position.
function residual(i, j, noise, pred) {
  if (i === j) return noise[i];
  if ((i === 2 && j === 5) || (i === 5 && j === 2)) {
    return 0.75 * pred.pairLink * sqrt(noise[i] * noise[j]);
  }
  return 0;
}

function addRisk(i, tide, filtered, problem, aversion) {
  const { Q, a, book, held, pred, noise, factor } = problem;
  const market = 0.44 * tide.market + 0.56 * filtered.market;
  const idio = 0.44 * tide.own[i] + 0.56 * filtered.own[i];
  const { reading, gap } = problem;
  const { pulse, surge } = reading.signal;
  const tilt = clip(-0.08 * gap[i] + 0.06 * surge[i] + 0.15 * pulse[i], 0.75);
  const adjusted = idio * exp(0.5 * reading.pulse[i] + tilt);
  for (let j = 0; j < N; j++) {
    const stable = tide.betas[i] * tide.betas[j] * tide.market;
    const learned = filtered.beta[i] * filtered.beta[j] * filtered.market;
    const common = 0.44 * stable + 0.56 * learned;
    const local = residual(i, j, noise, pred);
    const specific = 0.23 * (i === j ? adjusted : 0) + 0.77 * local;
    const fitted = reading.beta[i] * reading.beta[j] * market;
    const recent = 0.65 * common + 0.35 * fitted;
    const shared = recent + 0.77 * (factor * pred.beta[i] * pred.beta[j] - recent);
    const tracked = i === j ? idio : 0;
    const pull = TRACKING * (tracked + HEDGE * common);
    const impact = i === j ? IMPACT * specific : 0;
    Q[i * N + j] = aversion * (specific + FACTOR * shared) + pull + impact;
    a[i] += pull * book[j] + impact * held[j];
  }
}

// If the reference has been accumulating the same trade, a partial move
// now may save a trade later. Shrink that estimate for small signals.
// A large existing holding instead carries the risk of a later unwind.
function continuation(i, { book, held, previous, flow }, own, hours, unwind) {
  const change = hours === 0 ? 0 : book[i] - previous[i];
  flow[i] = 0.8 * flow[i] + change;
  previous[i] = book[i];
  const scale = max(0.01, min(0.1, 0.0002 / sqrt(own)));
  const ahead = book[i] - 0.9 * held[i] + 2.6 * flow[i];
  return 0.16 * tanh(ahead / (0.75 * scale)) - 0.18 * unwind * tanh(held[i] / scale);
}

// Measure signal strength in units of own risk. Pooling across names
// and over five days keeps one volatile hour from setting risk appetite.
function forecast({ reading, a, sigma, gap, pred, noise, factor }, tide, filtered, currents) {
  const { signal, pulse } = reading;
  let energy = 0;
  for (let i = 0; i < N; i++) {
    sigma[i] = sqrt(0.55 * tide.own[i] + 0.45 * filtered.own[i]);
    gap[i] = clip(log(tide.own[i] / filtered.own[i]), 1.6);
    const drift = 0.34 * tide.drift[i] + 0.4 * currents.drift[i] + 0.26 * filtered.nextDrift[i];
    const mixed = 0.91 * drift + 0.09 * signal.drift[i];
    a[i] = mixed * exp(-0.035 * gap[i] - clip(0.45 * pulse[i], 0.55));
    a[i] += clip(-0.04 * pulse[i], 0.25) * sigma[i];
    const systematic = factor * pred.beta[i] * pred.beta[i];
    noise[i] = 1.32 * pred.varP[i] + 0.15 * systematic;
    const arithmetic = pred.mu[i] + 0.5 * (noise[i] + systematic);
    a[i] += 0.33 * (arithmetic - a[i]) + 0.04 * tide.betas[i] * reading.market;
    energy += (a[i] / sigma[i]) ** 2 / N;
  }
  return clip((sqrt(energy) - 0.12) / 0.047, 2.5);
}

// A wider candle than usual temporarily increases the variance and
// stretches the period over which the symbol has to earn back its fee.
function prepare(problem, tide, filtered, currents, costs, hours) {
  const { held, trade, a, sigma, reading } = problem;
  const horizon = max(1, min(hours === 0 ? 0.75 * HORIZON : HORIZON, WINDOW - hours));
  const level = forecast(problem, tide, filtered, currents);
  problem.strength += (level - problem.strength) / 120;
  const aversion = WHOLE * exp(-0.12 * problem.strength);
  for (let i = 0; i < N; i++) {
    const support = clip((sign(held[i]) * a[i] / sigma[i] - 0.09) / 0.16, 1.6);
    const unwind = max(0.2, min(2, 1 + 0.58 * support));
    const ratio = clip(log(costs[i] / sigma[i]) - 0.4, 1);
    const shock = 0.12 * reading.signal.pulse[i] + 0.25 * reading.pulse[i];
    trade[i] = costs[i] / horizon * exp(-0.38 * ratio - shock);
    a[i] *= exp(-0.04 * ratio);
    a[i] += trade[i] * continuation(i, problem, tide.own[i], hours, unwind);
    addRisk(i, tide, filtered, problem, aversion);
  }
}

// The available distance is a constraint in the optimisation. Raise its
// marginal price when necessary, preserving trades that pay the most.
function reconcile(problem, hours, spent) {
  const { held, book } = problem;
  // Limit early draws as well as total distance. The initial advance
  // disappears over two weeks and stays at zero thereafter.
  const n = hours + 1;
  const room = EARLY_RATE * hours + 2.5 - spent;
  const credit = ADVANCE * max(0, 1 - (n / REPAY) ** 3);
  const available = PER_HOUR * n + credit - spent;
  const limit = min(STEP, max(0, min(available, room + EARLY_RATE)));
  const reserve = max(0, min(room, 2 * available));
  const premium = 1 + 1.3 * exp(-reserve / 0.95);
  const pace = (HISTORY * AIM + spent) / (HISTORY + hours);
  const price = RATE * AIM * exp(clip(problem.cycle, 0.6) + 1.33 * (pace / AIM - 1) - 0.3 * clip(problem.strength, 1.5)) * premium;
  const w = held.slice();
  cheapest(w, (more) => settle(w, problem, price + more), (x) => distance(x, book) <= limit);
  const target = grossOf(w) <= 1 ? w : book;
  const far = distance(target, book), use = min(limit, far);
  const share = far > 0 ? use / far : 0;
  for (let i = 0; i < N; i++) held[i] = book[i] + share * (target[i] - book[i]);
  return use;
}

function answerOf(held) {
  const answer = {};
  for (let i = 0; i < N; i++) {
    const v = trunc(held[i] * GRID);
    if (v) answer[SYMBOLS[i]] = v / GRID;
  }
  return answer;
}

export function createReconciliation() {
  const held = vector(), book = vector();
  const { observe, reading } = createReadings();
  const problem = {
    reading, cycle: 0, pred: null, factor: 0, noise: vector(),
    strength: 0, gap: vector(), sigma: vector(), a: vector(),
    Q: new Float64Array(N * N), held, trade: vector(), previous: vector(), flow: vector(), book,
  };
  let hours = 0, spent = 0;
  function decide(tide, filtered, currents, costs, reference, pred) {
    problem.pred = pred;
    problem.factor = 0.92 * pred.mktP;
    for (let i = 0; i < N; i++) book[i] = reference[SYMBOLS[i]] || 0;
    // The initial no-trade centre is a prior, partway from flat to the
    // reference. Only subsequent centres are positions previously chosen.
    if (hours === 0) for (let i = 0; i < N; i++) held[i] = 0.4 * book[i];
    // Smooth the premium for high market risk and for low reference
    // exposure. Both make extra risk harder to justify.
    const load = clip(log(1e-7 + tide.market / 0.00005), 1);
    const gross = clip((grossOf(book) - 0.7) * 3, 1.4);
    const target = 0.08 * load - 0.075 * gross;
    problem.cycle += (target - problem.cycle) / min(60, 10 + hours);
    prepare(problem, tide, filtered, currents, costs, hours);
    spent += reconcile(problem, hours, spent);
    hours++;
    return answerOf(held);
  }
  return { observe, decide };
}
