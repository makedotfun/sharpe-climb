// The currents of single symbols: a drift of its own that every symbol gains and forgets over a day or two, and that the
// depth of its pool shares. Three hidden numbers a symbol are filtered together, hour by hour: the current, the part of
// the depth that has nothing to do with it, and the middle the depth returns to. An hour counts for less the wilder it
// was, by its own range and by the hours before it. How strong the currents are and how closely the depth follows them
// is not known: pairings of both are weighed by how well each has foretold the returns and the depths of all symbols.
import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt, LN2 } = Math;
const M = SYMBOLS.length;
const KEEP = exp(-1 / 40); // of a current over one hour
const FRESH = 1 - KEEP * KEEP;
const STRENGTHS = [0.12, 0.2, 0.3]; // drift of one spread of the current, in units of an hour's own noise
const TIES = [0.35, 0.65]; // correlation of the current with the depth
const TEMPER = 0.5; // evidence is discounted: neither noise is quite Gaussian
const BETA = [0.54, 1.49, 0.85, 1.14, 1.2, 0.86, 0.69, 1.23];
const USUAL = [0.24, 0.42, 0.16, 0.42, 0.47, 0.15, 0.18, 0.35].map((x) => (x * x) / 8760); // own variance of an hour
const MARKET = (0.7 * 0.7) / 8760;
const LONG = 168; // hours of memory of a usual level
const START = 24; // hours the levels above are worth
const QUICK = 1 - exp(-1 / 10); // how fast the present level of the noise is followed
const PRESENT = 0.7; // its share in the noise expected of the next hour
const RANGE = 0.4; // share of what the hour's own range says
const CLIP = 2; // how far one hour is believed, in units of its noise
const WILD = 12; // how far one hour's range is
const BETA_PRIOR = 0.3;
const SPREAD = 0.14; // of the log depth around its middle
const SPREAD_HOURS = 40;
const JUMP = 0.1; // of all pools at once: the market's, not a symbol's

function median(x) {
  const s = [...x].sort((a, b) => a - b);
  return 0.5 * (s[M / 2 - 1] + s[M / 2]);
}

// Variance of one hour as its high, low, open and close show it.
const rangeOf = (b) => max(1e-9, 0.5 * log(b.h / b.l) ** 2 - (2 * LN2 - 1) * log(b.c / b.o) ** 2);

// One pairing's filter of one symbol: mean and covariance (row by row) of current, unrelated depth and middle.
function createState() {
  return { mean: Float64Array.of(0, 0, 0), cov: Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 4) };
}

const FADE = Float64Array.of(KEEP * KEEP, KEEP * KEEP, KEEP, KEEP * KEEP, KEEP * KEEP, KEEP, KEEP, KEEP, 1);
const reach = new Float64Array(3);
const seen = { miss: 0, size: 0 };

// Takes one reading of `look` . state with the given noise; leaves the miss and its variance in `seen`.
function read({ mean, cov }, look, value, noise, most) {
  for (let i = 0; i < 3; i++) reach[i] = cov[3 * i] * look[0] + cov[3 * i + 1] * look[1] + cov[3 * i + 2] * look[2];
  const size = reach[0] * look[0] + reach[1] * look[1] + reach[2] * look[2] + noise, root = sqrt(size);
  const miss = value - (mean[0] * look[0] + mean[1] * look[1] + mean[2] * look[2]);
  const step = max(-most, min(most, miss / root)) / root;
  for (let i = 0; i < 3; i++) {
    const pull = reach[i] / size;
    mean[i] += reach[i] * step;
    for (let j = 0; j < 3; j++) cov[3 * i + j] -= pull * reach[j];
  }
  seen.miss = (miss * miss) / size;
  seen.size = size;
}

function forget({ mean, cov }) {
  mean[0] *= KEEP;
  mean[1] *= KEEP;
  for (let i = 0; i < 9; i++) cov[i] *= FADE[i];
  cov[0] += FRESH;
  cov[4] += FRESH;
  cov[8] += 1e-7;
}

// Own returns of an hour, the market's move taken out, in units of their usual spread, with the noise expected of them.
function createShocks() {
  const own = Float64Array.from(USUAL), beta = Float64Array.from(BETA), cross = beta.map((b) => b * MARKET);
  const quick = new Float64Array(M).fill(1), usual = beta.map((b, i) => own[i] + b * b * MARKET);
  const level = { own, beta, market: MARKET };
  let hours = START;

  function expected(ranges, rate) {
    return ranges.map((x, i) => {
      const now = min(x / usual[i], WILD);
      usual[i] += rate * (min(x, WILD * usual[i]) - usual[i]);
      return (1 - RANGE) * (1 - PRESENT + PRESENT * quick[i]) + RANGE * now;
    });
  }

  function take(r, ranges) {
    const rate = max(1 / LONG, 1 / ++hours), noise = expected(ranges, rate);
    let top = 0, all = 0;
    for (let i = 0; i < M; i++) {
      const w = beta[i] / (own[i] * noise[i]);
      top += w * r[i];
      all += w * beta[i];
    }
    const move = top / all, z = new Float64Array(M);
    level.market += rate * (move * move - level.market);
    for (let i = 0; i < M; i++) {
      const rest = r[i] - beta[i] * move, size = rest * rest + (beta[i] * beta[i]) / all, most = CLIP * sqrt(noise[i]);
      z[i] = max(-most, min(most, rest / sqrt(own[i])));
      quick[i] += QUICK * (min(size / own[i], CLIP * CLIP) - quick[i]);
      own[i] += rate * (min(size, CLIP * CLIP * own[i]) - own[i]);
      cross[i] += rate * (r[i] * move - cross[i]);
      beta[i] = (cross[i] / level.market + BETA_PRIOR * BETA[i]) / (1 + BETA_PRIOR);
    }
    return { z, noise };
  }
  return { level, take };
}

// Log depths since the first hour, jumps of all pools at once taken out, in units of their spread.
function createDepths() {
  const first = new Float64Array(M);
  let last = null, before = null, shift = 0, moved = SPREAD * SPREAD * SPREAD_HOURS, hours = SPREAD_HOURS;
  return (opened, closed) => {
    const gap = before ? median(opened.map((x, i) => x - before[i])) : 0;
    if (abs(gap) > JUMP) shift += gap;
    before = closed;
    const now = closed.map((x) => x - shift);
    if (last) {
      for (let i = 0; i < M; i++) moved += min((now[i] - last[i]) ** 2, 0.02) / (2 * (1 - KEEP)) / M;
      hours++;
    } else first.set(now);
    last = now;
    return now.map((x, i) => (x - first[i]) / sqrt(moved / hours));
  };
}

/** `observe` takes the bars of every closed hour, in the order of SYMBOLS. */
export function createCurrents() {
  const shocks = createShocks(), depths = createDepths(), drift = new Float64Array(M);
  const pairings = STRENGTHS.flatMap((a) => TIES.map((tie) => (
    { a, alone: Float64Array.of(a, 0, 0), look: Float64Array.of(tie, sqrt(1 - tie * tie), 1), fit: 0, states: Array.from({ length: M }, createState) })));
  let last = null;

  function advance(pairing, shock, depth) {
    const { alone, look, states } = pairing;
    let miss = 0;
    states.forEach((state, i) => {
      if (shock) {
        read(state, alone, shock.z[i], shock.noise[i], Infinity);
        forget(state);
        miss += seen.miss + log(seen.size);
      }
      read(state, look, depth[i], 1e-6, 6);
      if (shock) miss += min(seen.miss, 16) + log(seen.size);
    });
    pairing.fit -= 0.5 * TEMPER * miss;
  }

  function observe(bars) {
    const close = bars.map((b) => log(b.c));
    const shock = last && shocks.take(close.map((x, i) => x - last[i]), bars.map(rangeOf));
    const depth = depths(bars.map((b) => log(b.o_depth[0])), bars.map((b) => log(b.c_depth[0])));
    last = close;
    for (const pairing of pairings) advance(pairing, shock, depth);
    const top = pairings.reduce((most, p) => max(most, p.fit), -Infinity);
    let all = 0;
    drift.fill(0);
    for (const { a, fit, states } of pairings) {
      const w = exp(fit - top);
      all += w;
      for (let i = 0; i < M; i++) drift[i] += w * a * states[i].mean[0];
    }
    for (let i = 0; i < M; i++) drift[i] *= sqrt(shocks.level.own[i]) / all;
  }

  /** drift: expected own log return of the next hour; level: {own, beta, market}, variances of an hour. */
  return { observe, drift, level: shocks.level };
}
