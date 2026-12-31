// The tide under each symbol's own return: a drift that comes and goes with a memory of about two days, and the variances of
// the coming hour. Three signs show the tide: the depth of the symbol's pool, its calm (calm.js) and its own past moves.
//
// Two readers look at them. One weighs twelve models by what they have foretold on this path (tide-models.js); the other has
// fixed weights and remembers moves for a shorter time. Each is wrong in its own way, so the tide is the mean of both.
import { createCalm } from './calm.js';
import { createTideModels } from './tide-models.js';
import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt } = Math;
const M = SYMBOLS.length;
const HOUR = 1 / 8760;
const BETAS = [0.54, 1.49, 0.85, 1.14, 1.2, 0.86, 0.69, 1.23]; // sensitivity to the market
const VOLATILITY = [0.24, 0.42, 0.16, 0.42, 0.47, 0.15, 0.18, 0.35]; // a year's, of the own part
const MARKET = 0.49 * HOUR; // variance to start from
const SLOW = 1 - exp(-1 / 120); // pace of the variances
const START = 24; // hours the starting variances count for
const SLACK = 1 - exp(-1 / 45); // pace at which a depth returns to its middle
const JOLT = 0.1; // a common jump of all pools: no symbol's own news
const DEPTH_SPREAD = 0.0196, DEPTH_HOURS = 40;
const BY_DEPTH = 0.068, BY_CALM = 0.035, BY_PAST = 0.115; // tide of the fixed reader, in own deviations of an hour
const PAST = exp(-1 / 14); // share of a move that is remembered an hour later
const PLAIN = 0.5; // square of a move, in deviations, that is remembered at half its size; larger ones fade away
const EACH = 0.6; // weight of either reader: together more than one, since a mean of two doubtful readings is too tame
const SWELL = 0.51; // log variance of the hours to come per unit of calm lost
const WAKE = 0.15, STIR = 0.1; // pace at which large moves wake a symbol and the market
const LARGEST = 16; // square of a move, in deviations, beyond which it wakes no further
const OWN_BY_OWN = 0.55, OWN_BY_ALL = 0.37, ALL_BY_ALL = 0.7; // share of that waking which lasts into the next hour
const LEAST = 0.4; // of a usual variance that is left after quiet hours

const within = (x, most) => min(most, max(-most, x));
const middleOf = (list) => { const s = Array.from(list).sort((a, b) => a - b), h = s.length / 2; return (s[h - 1] + s[h]) / 2; };

// Depth of every pool around the best middle of a slowly returning series, in units of its spread.
function createDepths() {
  const begin = new Float64Array(M), inner = new Float64Array(M), depth = new Float64Array(M), deep = new Float64Array(M);
  let hours = 0, jolts = 0, roam = DEPTH_SPREAD * DEPTH_HOURS;

  function take(i, now) {
    if (hours === 0) begin[i] = now;
    else roam += min((now - depth[i]) ** 2, 0.02) / (SLACK * (2 - SLACK)) / M;
    if (hours > 1) inner[i] += depth[i];
    depth[i] = now;
  }

  return (bars) => {
    if (hours > 0) {
      const jolt = middleOf(bars.map((b, i) => log(b.o_depth[0]) - depth[i] - jolts));
      if (abs(jolt) > JOLT) jolts += jolt;
    }
    for (let i = 0; i < M; i++) take(i, log(bars[i].c_depth[0]) - jolts);
    const unit = sqrt(roam / (DEPTH_HOURS + hours)), ends = 2 + SLACK * max(0, hours - 1);
    if (hours > 0) for (let i = 0; i < M; i++) deep[i] = within((depth[i] - (begin[i] + depth[i] + SLACK * inner[i]) / ends) / unit, 3.5);
    hours++;
    return deep;
  };
}

/** `observe` takes the closed bars of an hour, in the order of SYMBOLS, and brings the drifts and variances up to date. */
export function createTide() {
  const models = createTideModels(), depthsOf = createDepths(), calmOf = createCalm();
  const close = new Float64Array(M), left = new Float64Array(M), units = new Float64Array(M), past = new Float64Array(M);
  const usual = Float64Array.from(VOLATILITY, (x) => x * x * HOUR), calmed = Float64Array.from(usual), awake = new Float64Array(M).fill(1);
  // drift: expected own log return of the next hour; own, market: variances to expect of the own parts and of the market
  const tide = { drift: new Float64Array(M), own: Float64Array.from(usual), market: MARKET, betas: BETAS, observe };
  let hours = 0, market = MARKET, stir = 1, deep = null, calm = null;

  // Splits the moves of an hour into the market's and each symbol's own.
  function split(moves) {
    let sum = 0, sure = 1 / market;
    for (let i = 0; i < M; i++) {
      sum += BETAS[i] / usual[i] * moves[i];
      sure += BETAS[i] / usual[i] * BETAS[i];
    }
    for (let i = 0; i < M; i++) left[i] = moves[i] - BETAS[i] * sum / sure;
    return { common: sum / sure, unsure: 1 / sure };
  }

  // Large moves wake a symbol and the whole market for some hours.
  function wake(common) {
    for (let i = 0; i < M; i++) awake[i] += WAKE * (min(LARGEST, left[i] ** 2 / calmed[i]) - awake[i]);
    stir += STIR * (min(LARGEST, common ** 2 / market) - stir);
  }

  // The usual variances follow slowly.
  function follow(common, unsure) {
    const pace = max(SLOW, 1 / (START + hours));
    market += SLOW * (min(common ** 2 + unsure, 12 * market) - market);
    for (let i = 0; i < M; i++) usual[i] += pace * (min(left[i] ** 2 + BETAS[i] ** 2 * unsure, 10 * usual[i]) - usual[i]);
  }

  // Both readers learn from an hour. The larger a move is for the hour it came in, the less of it is tide.
  function learn(moves) {
    const { common, unsure } = split(moves);
    for (let i = 0; i < M; i++) {
      const x = left[i] / sqrt(tide.own[i]);
      past[i] = PAST * past[i] + x / (1 + x * x / PLAIN);
      units[i] = within(left[i] / sqrt(usual[i]), 4);
    }
    models.learn(units, deep, calm);
    wake(common);
    follow(common, unsure);
  }

  function foretell() {
    const { drift, own } = tide;
    models.foretell(deep, calm, drift);
    for (let i = 0; i < M; i++) {
      calmed[i] = usual[i] * exp(-SWELL * calm[i]);
      const fixed = BY_DEPTH * deep[i] + BY_CALM * calm[i] + BY_PAST * past[i];
      drift[i] = EACH * (sqrt(usual[i]) * drift[i] + sqrt(calmed[i]) * fixed);
      own[i] = calmed[i] * max(LEAST, 1 + OWN_BY_OWN * (awake[i] - 1) + OWN_BY_ALL * (stir - 1));
    }
    tide.market = market * max(LEAST, 1 + ALL_BY_ALL * (stir - 1));
  }

  function observe(bars) {
    const closes = bars.map((b) => log(b.c));
    if (hours > 0) learn(closes.map((x, i) => x - close[i]));
    close.set(closes);
    deep = depthsOf(bars);
    calm = calmOf(bars);
    hours++;
    foretell();
  }

  return tide;
}
