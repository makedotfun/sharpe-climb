// A trending market swings a little wider than a calm one, and the drifts are at their strongest while it trends. Outside
// stress the variance of the whole market therefore moves between two levels, GAP above and below an unknown middle, and the
// width of the bars tells which one rules: a forward and a backward pass over blocks of hours for a row of possible middles,
// mixed by how well each explains the path. A path that shows a single level keeps even odds. The phase is read as
// turning sooner than the head allows, so a stretch of wide or narrow bars is taken at nearer to face value.
const { exp, log, max, min } = Math;
const GAP = log(1.12);
const MIDDLES = Array.from({ length: 11 }, (_, j) => (j - 5) * GAP / 3);
const BLOCK = 6; // hours read as one
const TURNING = 220; // hours: two blocks h hours apart are in the same phase with chance (1 + exp(-2 h / TURNING)) / 2
const WEIGHT = 1.5; // of one hour's squared miss: eight bars share their shocks and count like six degrees of freedom
const TRUST = 0.025; // share of the log odds that one hour hands on, since neighbouring hours repeat the same evidence
const CERTAIN = 6; // log odds beyond which more evidence changes nothing

/** Chance that the phase has changed after so many hours. */
export const turned = (hours) => 0.5 * (1 - exp(-2 * hours / TURNING));
const TURN = Float64Array.from({ length: BLOCK + 1 }, (_, h) => turned(h)); // every possible block length

// Per block, reused from call to call: first hour, length, opening after stress, hours read, sum of widths, log of the mean
// bar width against the model without the two levels; the chances of the two levels and the mixed level.
let room = 0, from, hours, fresh, read, sum, seen, high, low, level;
const ups = MIDDLES.map(() => new Float64Array(0)), totals = new Float64Array(MIDDLES.length);
const weights = new Float64Array(MIDDLES.length);

function makeRoom(count) {
  if (count <= room) return;
  room = count;
  from = new Int32Array(count); hours = new Int32Array(count); fresh = new Uint8Array(count); read = new Int32Array(count);
  sum = new Float64Array(count); seen = new Float64Array(count); high = new Float64Array(count); low = new Float64Array(count);
  level = new Float64Array(count);
  for (let j = 0; j < ups.length; j++) ups[j] = new Float64Array(count);
}

function countBlocks(n, stress) {
  let count = 0, run = 0;
  for (let t = 0; t < n; t++) {
    if (stress[t]) run = 0;
    else if (run === 0 || run === BLOCK) { count++; run = 1; } else run++;
  }
  return count;
}

// Blocks outside stress, into the buffers; returns their number.
function blocksOf({ n, stress, width, lift }) {
  makeRoom(countBlocks(n, stress));
  let k = -1, run = 0;
  for (let t = 0; t < n; t++) {
    if (stress[t]) { run = 0; continue; }
    if (run === 0 || run === BLOCK) {
      k++;
      from[k] = t; fresh[k] = run === 0 ? 1 : 0; read[k] = 0; sum[k] = 0; run = 0;
    }
    hours[k] = ++run;
    if (width[t] >= 0) { read[k]++; sum[k] += width[t] * lift[t]; }
  }
  for (let i = 0; i <= k; i++) seen[i] = read[i] ? log(max(0.1, sum[i] / read[i])) : 0;
  return k + 1;
}

// One middle: chance of the upper level in every block given the whole path (into ups[j]), and the log likelihood.
function readAround(j, count) {
  const middle = MIDDLES[j], up = ups[j], hi = high, lo = low, r = read, x = seen, len = hours, opens = fresh;
  let chance = 0.5, total = 0;
  for (let t = 0; t < count; t++) {
    const w = -WEIGHT * r[t], e = x[t] - middle, a = w * (e - GAP) ** 2, b = w * (e + GAP) ** 2, top = max(a, b), d = a - b;
    let ha = 1, lb = 1; // exp(a - top) and exp(b - top): one of them is exp(0)
    if (d >= 0) lb = exp(-d);
    else if (d < 0) ha = exp(d);
    else { ha = exp(a - top); lb = exp(b - top); }
    hi[t] = ha; lo[t] = lb;
    const s = TURN[len[t]], before = opens[t] ? 0.5 : chance * (1 - s) + (1 - chance) * s;
    const h = before * ha, all = h + (1 - before) * lb;
    up[t] = chance = h / all;
    total += top + log(all);
  }
  let later = 0.5; // what the blocks behind say about the upper level
  for (let t = count - 1; t >= 0; t--) {
    const u = up[t];
    up[t] = u * later / (u * later + (1 - u) * (1 - later));
    if (opens[t]) { later = 0.5; continue; }
    const a = later * hi[t], q = a / (a + (1 - later) * lo[t]), s = TURN[len[t]];
    later = q * (1 - s) + (1 - q) * s;
  }
  return total;
}

// Mixes the middles by their weights into the level of every block and sets the odds; returns the hours read.
function mix(count, odds) {
  let mean = 0, length = 0;
  for (let t = 0; t < count; t++) {
    let up = 0, lv = 0;
    for (let j = 0; j < ups.length; j++) {
      const w = weights[j], u = ups[j][t];
      up += w * u;
      lv += w * (MIDDLES[j] + (2 * u - 1) * GAP);
    }
    level[t] = lv;
    mean += hours[t] * lv;
    length += hours[t];
    odds.fill(TRUST * max(-CERTAIN, min(CERTAIN, log(up / (1 - up)))), from[t], from[t] + hours[t]);
  }
  return mean / length;
}

/** Sets for the model's next pass: lift, the variance level of every hour (mean one), and odds, the hour's share of the log
 * odds that the market trends; liftNow is the level of the last hour. `width`: bar width per unit of the model's variance. */
export function readTrendLevel(s) {
  const { n, stress, lift, odds } = s, count = blocksOf(s);
  lift.fill(1, 0, n);
  odds.fill(0, 0, n);
  s.liftNow = 1;
  if (!count) return;
  let top = -Infinity, all = 0;
  for (let j = 0; j < totals.length; j++) top = max(top, totals[j] = readAround(j, count));
  for (let j = 0; j < totals.length; j++) all += weights[j] = exp(totals[j] - top);
  for (let j = 0; j < totals.length; j++) weights[j] /= all;
  const mean = mix(count, odds);
  let now = 1;
  for (let t = 0; t < count; t++) lift.fill(now = exp(level[t] - mean), from[t], from[t] + hours[t]);
  if (!stress[n - 1]) s.liftNow = now;
}
