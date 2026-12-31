// Slow drifts in the symbols' own parts. Apart from the market every symbol leans one way for a day or two, then the
// lean fades and another one forms. Part of it shows in the depth of the symbol's pool; a Kalman filter reads the rest off
// the closed hours. Every hour counts by the variance the volatility model gives it, so a wild hour moves the estimate less
// than a calm one. The model is refitted twice a day, and the filter then starts over; in between both only go on.
import { SYMBOLS } from './universe.js';
import { barVariance, createVolatility } from './volatility.js';

const { abs, exp, log, max, min, sign, sqrt } = Math;
const M = SYMBOLS.length;
const HOUR = 3600000;
const WARMUP = 167; // closed hours before the first answer that counts
const EVERY = 12; // hours between two fits, besides those at an edge of the stress
const REACH = 300; // hours that a new start of the filter goes back
const KEEP = exp(-1 / 37); // share of a drift that is left an hour later
const SIZE = 0.2; // spread of the drifts against the own deviation of an hour
const USUAL = [33, 60, 22, 62, 67, 21.5, 26.5, 50]; // usual own deviations of an hour, in basis points
const SQUARE = 1.27; // mean square of an own shock
const CLIP = 2; // deviations beyond which a surprise says no more
const PAIRED = [1, 1, 0.75, 1, 1, 0.75, 1, 1]; // JITOSOL and SOL share own shocks: less than two readings of the market
const SHOWN = 0.4; // correlation of a drift with the depth of its pool
const DEPTH_SPREAD = 0.15; // of a log depth around its middle
const TOGETHER = 0.1; // a jump of all pools at once says nothing about one symbol, but starts or ends a time of stress
const ALIKE = 0.002; // how closely six of the jumps agree then
const LONG_RUN = 0.36; // weight of the long-run variance against the present one in the variance ahead
const LASTING = 0.75; // share of a wide level's excess that lasts over the coming hours
const FIRST_STEP = 11 / 72; // share of an hour's variance before its fills, which no other symbol hedges
const MARKET_AHEAD = 1.13 - FIRST_STEP; // variance with jumps, per unit of the model's market level
const OWN_AHEAD = 1.72 - FIRST_STEP / 3; // and of an own level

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
function createReader(vol, depths) {
  const rest = new Float64Array(M), unsure = new Float64Array(M), drift = new Float64Array(M);
  const spread = new Float64Array(M), hidden = new Float64Array(M);
  let read = 0;

  // What the depth after hour t shows of the drifts, on top of the rest.
  function addShown(t) {
    const row = depths.rows[t];
    for (let i = 0; i < M; i++) {
      const wide = (row[i] - depths.middle[i]) / DEPTH_SPREAD;
      drift[i] = rest[i] + SHOWN * sqrt(spread[i]) * max(-3, min(3, wide));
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
        rest[i] = KEEP * (rest[i] + gain * max(-limit, min(limit, surprise)));
        unsure[i] = KEEP * KEEP * unsure[i] * (1 - gain) + (1 - KEEP * KEEP) * hidden[i];
      }
      addShown(read + 1);
    }
    return drift;
  }

  // Quiet paths have the larger drifts for their size: the spread lies halfway between this path's level and the usual.
  function start() {
    for (let i = 0; i < M; i++) {
      spread[i] = SIZE * SIZE * sqrt(SQUARE * vol.own[i]) * USUAL[i] / 10000;
      hidden[i] = unsure[i] = (1 - SHOWN * SHOWN) * spread[i];
    }
    rest.fill(0);
    read = max(0, vol.n - REACH);
    addShown(read);
    return go();
  }

  return { start, go };
}

// Variances of the coming hours: every symbol's own part and one market level.
function variancesAhead({ n, beta, own, market, hi, hm, stress, stressed, liftNow }) {
  const scale = stress[n - 1] ? stressed ** 2 : 1 + LASTING * (liftNow - 1);
  const ahead = (now) => scale * (LONG_RUN + (1 - LONG_RUN) * now), level = market * ahead(hm);
  return { beta, market: MARKET_AHEAD * level, own: own.map((x, i) => OWN_AHEAD * x * ahead(hi[i]) + FIRST_STEP * beta[i] ** 2 * level) };
}

/** Takes every closed hour; returns the own drifts expected in the next one with its variances, or null in the warm-up. */
export function createOwnDrifts() {
  const vol = createVolatility(), depths = createDepths(), reader = createReader(vol, depths);
  let last = null, jumps = 0, due = true;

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
      return reader.go();
    }
    due = false;
    vol.fit();
    return reader.start();
  }

  return (hour) => {
    const bars = SYMBOLS.map((s) => hour.bars[s]);
    const now = { bars, close: bars.map((b) => log(b.c)), opened: bars.map((b) => log(b.o_depth[0])), closed: bars.map((b) => log(b.c_depth[0])), whole: !bars.some((b) => b.filled) };
    if (last) learn(now, (hour.t / HOUR) % 24);
    last = now;
    depths.push(now.closed.map((x) => x - jumps));
    return vol.n < WARMUP ? null : { drift: readNow(), ...variancesAhead(vol) };
  };
}
