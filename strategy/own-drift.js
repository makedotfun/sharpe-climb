// Slow drifts in the symbols' own parts. Apart from the market every symbol leans one way for a day or two, then the
// lean fades and another one forms. Part of it shows in the depth of the symbol's pool; a Kalman filter reads the rest off
// the closed hours. Every hour counts by the variance the volatility model gives it, so a wild hour moves the estimate less
// than a calm one. Alongside the base filter, a faster 25-hour companion filter, sub-hourly pool-depth and close-location
// confirmation, JITOSOL-SOL shared shock covariance, and simple-return convexity form the outlook for the second lean step.
import { JITOSOL, readPair, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';
import { barVariance, createVolatility } from './volatility.js';

const { abs, exp, log, max, min, sign, sqrt } = Math;
const M = SYMBOLS.length;
const HOUR = 3600000;
const WARMUP = 167; // closed hours before the first answer that counts
const EVERY = 12; // hours between two fits, besides those at an edge of the stress
const REACH = 300; // hours that a new start of the filter goes back
const KEEP = exp(-1 / 37); // share of a drift that is left an hour later
const FAST_KEEP = exp(-1 / 25); // faster companion decay for shorter-lived drift pulses
const SIZE = 0.2; // spread of the drifts against the own deviation of an hour
const FAST_SIZE = 0.22;
const USUAL = [33, 60, 22, 62, 67, 21.5, 26.5, 50]; // usual own deviations of an hour, in basis points
const SQUARE = 1.27; // mean square of an own shock
const CLIP = 2; // deviations beyond which a surprise says no more
const PAIRED = [1, 1, 0.75, 1, 1, 0.75, 1, 1]; // JITOSOL and SOL share own shocks: less than two readings of the market
const SHOWN = 0.4; // correlation of a drift with the depth of its pool
const FAST_SHOWN = 0.44;
const DEPTH_SPREAD = 0.15; // of a log depth around its middle
const TOGETHER = 0.1; // a jump of all pools at once says nothing about one symbol, but starts or ends a time of stress
const ALIKE = 0.002; // how closely six of the jumps agree then
const LONG_RUN = 0.75; // weight of the long-run variance against the present one in the variance ahead
const LASTING = 0.75; // share of a wide level's excess that lasts over the coming hours
const FIRST_STEP = 11 / 72; // share of an hour's variance before its fills, which no other symbol hedges
const MARKET_AHEAD = 1.13 - FIRST_STEP; // variance with jumps, per unit of the model's market level
const OWN_AHEAD = 1.38 - FIRST_STEP / 3; // and of an own level
const PAIR_SHARE = 0.7; // share of JITOSOL-SOL own variance carried by their linked shocks
const FAST_BLEND = 0.55;
const INTRA_WEIGHT = 0.045;
const CLV_WEIGHT = 0.065;

const middleOf = (x) => [...x].sort((a, b) => a - b).slice(M / 2 - 1, M / 2 + 1).reduce((sum, y) => sum + 0.5 * y, 0);

// Log depths of the pools, the jumps that all of them make at once taken out, and the middle of each, which forgets with
// KEEP: the ends of the series count fully, the hours between by what they add.
function createDepths() {
  const rows = [], inner = new Float64Array(M), middle = new Float64Array(M);
  return {
    rows,
    middle,
    push(row) {
      const last = rows.length, add = 1 - KEEP;
      if (last > 1) for (let i = 0; i < M; i++) inner[i] += rows[last - 1][i];
      rows.push(row);
      if (last) for (let i = 0; i < M; i++) middle[i] = (rows[0][i] + row[i] + add * inner[i]) / (2 + add * (last - 1));
    },
  };
}

// Expected own log return of every symbol in the next hour: `start` reads the hours so far, `go` the hours since.
function createReader(vol, depths, keep = KEEP, size = SIZE, shown = SHOWN) {
  const rest = new Float64Array(M), unsure = new Float64Array(M), drift = new Float64Array(M);
  const spread = new Float64Array(M), hidden = new Float64Array(M);
  let read = 0;

  // What the depth after hour t shows of the drifts, on top of the rest.
  function addShown(t) {
    const row = depths.rows[t];
    for (let i = 0; i < M; i++) {
      const wide = (row[i] - depths.middle[i]) / DEPTH_SPREAD;
      drift[i] = rest[i] + shown * sqrt(spread[i]) * max(-3, min(3, wide));
    }
  }

  function go() {
    const { n, r, iv, mv, beta } = vol;
    for (; read < n; read++) {
      const row = read * M;
      let top = 0, bottom = 1 / mv[read];
      for (let i = 0; i < M; i++) {
        const w = PAIRED[i] * beta[i] / iv[row + i];
        top += w * (r[row + i] - drift[i]);
        bottom += w * beta[i];
      }
      const market = top / bottom;
      for (let i = 0; i < M; i++) {
        const all = unsure[i] + SQUARE * iv[row + i] + beta[i] * beta[i] / bottom, gain = unsure[i] / all;
        const surprise = r[row + i] - beta[i] * market - drift[i], limit = CLIP * sqrt(all);
        rest[i] = keep * (rest[i] + gain * max(-limit, min(limit, surprise)));
        unsure[i] = keep * keep * unsure[i] * (1 - gain) + (1 - keep * keep) * hidden[i];
      }
      addShown(read + 1);
    }
    return drift;
  }

  // Quiet paths have the larger drifts for their size: the spread lies halfway between this path's level and the usual.
  function start() {
    for (let i = 0; i < M; i++) {
      spread[i] = size * size * sqrt(SQUARE * vol.own[i]) * USUAL[i] / 10000;
      hidden[i] = unsure[i] = (1 - shown * shown) * spread[i];
    }
    rest.fill(0);
    read = max(0, vol.n - REACH);
    addShown(read);
    return go();
  }

  return { start, go, spread };
}

// Sub-hourly pool liquidity additions and bar close location, smoothed exponentially across non-carried closed bars.
function createSubFlow() {
  const intra = new Float64Array(M), clv = new Float64Array(M);
  let seen = 0;
  return {
    intra,
    clv,
    push(bars, close, opened, closed) {
      for (let i = 0; i < M; i++) {
        const carried = Boolean(bars[i].filled);
        const flow = carried ? 0 : max(-0.15, min(0.15, closed[i] - opened[i]));
        const high = log(bars[i].h), low = log(bars[i].l);
        const loc = !carried && high > low + 1e-9 ? (2 * close[i] - high - low) / (high - low) : 0;
        intra[i] = seen === 0 ? flow : 0.94 * intra[i] + 0.06 * flow;
        clv[i] = seen === 0 ? loc : 0.95 * clv[i] + 0.05 * loc;
      }
      seen++;
    },
  };
}

// Variances of the coming hours: every symbol's own part, the market level, and JITOSOL-SOL linked covariance.
function variancesAhead({ n, beta, own, market, hi, hm, stress, stressed, liftNow }, pairLink) {
  const scale = stress[n - 1] ? stressed ** 2 : 1 + LASTING * (liftNow - 1);
  const ahead = (now) => scale * (LONG_RUN + (1 - LONG_RUN) * now), level = market * ahead(hm);
  const mkt = MARKET_AHEAD * level;
  const idio = own.map((x, i) => OWN_AHEAD * x * ahead(hi[i]) + FIRST_STEP * beta[i] ** 2 * level);
  const pairCov = PAIR_SHARE * pairLink * sqrt(idio[JITOSOL] * idio[SOL]);
  return { beta, market: mkt, own: idio, pairCov };
}

function buildNextDrift(base, fast, spread, sub, { own, beta, market }) {
  const out = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    const subTerm = sqrt(spread[i] || 1e-8) * (INTRA_WEIGHT * (sub.intra[i] / 0.025) + CLV_WEIGHT * (sub.clv[i] / 0.22));
    const convexity = 0.5 * (own[i] + beta[i] * beta[i] * market);
    out[i] = (1 - FAST_BLEND) * base[i] + FAST_BLEND * fast[i] + convexity + subTerm;
  }
  return out;
}

/** Takes every closed hour; returns the own drifts expected in the next one with its variances, or null in the warm-up. */
export function createOwnDrifts() {
  const vol = createVolatility(), depths = createDepths(), sub = createSubFlow();
  const reader = createReader(vol, depths), fastReader = createReader(vol, depths, FAST_KEEP, FAST_SIZE, FAST_SHOWN);
  let last = null, jumps = 0, due = true, pairLink = 0.35;

  function learn(now, hourOfDay) {
    const gaps = now.opened.map((x, i) => x - last.closed[i]), jump = middleOf(gaps), together = abs(jump) > TOGETHER;
    const edge = together && gaps.filter((x) => abs(x - jump) < ALIKE).length >= 6 ? sign(jump) : 0;
    const r = now.close.map((x, i) => x - last.close[i]);
    if (together) jumps += jump;
    if (edge || hourOfDay % EVERY === 0) due = true;
    vol.push(hourOfDay, r, now.bars.map((b, i) => barVariance(log(b.o), log(b.h), log(b.l), now.close[i], last.close[i])), now.whole && last.whole, edge);
  }

  // The drifts at the levels of a new fit, or carried on by the hours since the last one.
  function readNow() {
    if (!due) {
      vol.follow();
      return { drift: reader.go(), fast: fastReader.go() };
    }
    due = false;
    vol.fit();
    pairLink = readPair(vol).link;
    return { drift: reader.start(), fast: fastReader.start() };
  }

  return (hour) => {
    const bars = SYMBOLS.map((s) => hour.bars[s]);
    const now = { bars, close: bars.map((b) => log(b.c)), opened: bars.map((b) => log(b.o_depth[0])), closed: bars.map((b) => log(b.c_depth[0])), whole: !bars.some((b) => b.filled) };
    sub.push(bars, now.close, now.opened, now.closed);
    if (last) learn(now, (hour.t / HOUR) % 24);
    last = now;
    depths.push(now.closed.map((x) => x - jumps));
    if (vol.n < WARMUP) return null;
    const { drift, fast } = readNow(), vars = variancesAhead(vol, pairLink);
    return { drift, nextDrift: buildNextDrift(drift, fast, reader.spread, sub, vars), ...vars };
  };
}
