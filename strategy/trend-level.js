// A trending market swings a little wider than a calm one, and the drifts are at their strongest while it trends. Outside
// stress the variance of the whole market therefore moves between two levels, GAP above and below an unknown middle, and the
// width of the bars tells which one rules: a forward and a backward pass over blocks of hours for a row of possible middles,
// mixed by how well each explains the path. A path that shows a single level keeps even odds.
const { exp, log, max, min } = Math;
const GAP = log(1.12);
const MIDDLES = Array.from({ length: 11 }, (_, j) => (j - 5) * GAP / 3);
const BLOCK = 6; // hours read as one
const TURNING = 345; // hours: two blocks h hours apart are in the same phase with chance (1 + exp(-2 h / TURNING)) / 2
const WEIGHT = 1.5; // of one hour's squared miss: eight bars share their shocks and count like six degrees of freedom
const TRUST = 0.025; // share of the log odds that one hour hands on, since neighbouring hours repeat the same evidence
const CERTAIN = 6; // log odds beyond which more evidence changes nothing

// Both phase models use blocks of one to six hours.
const turnChance = (hours) => 0.5 * (1 - exp(-2 * hours / TURNING));
const TURNS = Array.from({ length: BLOCK + 1 }, (_, h) => turnChance(h));
export const turned = (hours) => Number.isInteger(hours) && hours >= 0 && hours <= BLOCK ? TURNS[hours] : turnChance(hours);

// Blocks outside stress: first hour, length, and the log of the mean bar width against the model without the two levels.
function blocksOf({ n, stress, width, lift }) {
  const blocks = [];
  let block = null;
  for (let t = 0; t < n; t++) {
    if (stress[t]) { block = null; continue; }
    if (!block || block.hours === BLOCK) {
      block = { from: t, fresh: !block, hours: 0, read: 0, sum: 0, seen: 0, turn: 0 };
      blocks.push(block);
    }
    block.hours++;
    if (width[t] >= 0) { block.read++; block.sum += width[t] * lift[t]; }
  }
  for (let t = 0; t < blocks.length; t++) {
    const b = blocks[t];
    if (b.read) b.seen = log(max(0.1, b.sum / b.read));
    b.turn = TURNS[b.hours];
  }
  return blocks;
}

// One middle: chance of the upper level in every block given the whole path, and the log likelihood.
function readAround(middle, blocks, high, low, up, offset) {
  const n = blocks.length;
  let chance = 0.5, total = 0;
  for (let t = 0; t < n; t++) {
    const { read, seen, fresh, turn: s } = blocks[t];
    const a = -WEIGHT * read * (seen - middle - GAP) ** 2, b = -WEIGHT * read * (seen - middle + GAP) ** 2, top = max(a, b);
    high[t] = exp(a - top);
    low[t] = exp(b - top);
    const before = fresh ? 0.5 : chance * (1 - s) + (1 - chance) * s;
    const sum = before * high[t] + (1 - before) * low[t];
    up[offset + t] = chance = before * high[t] / sum;
    total += top + log(sum);
  }
  let later = 0.5; // what the blocks behind say about the upper level
  for (let t = n - 1; t >= 0; t--) {
    const p = up[offset + t];
    up[offset + t] = p * later / (p * later + (1 - p) * (1 - later));
    const a = later * high[t], q = a / (a + (1 - later) * low[t]), s = blocks[t].turn;
    later = blocks[t].fresh ? 0.5 : q * (1 - s) + (1 - q) * s;
  }
  return total;
}

/** Sets for the model's next pass: lift, the variance level of every hour (mean one), and odds, the hour's share of the log
 * odds that the market trends; liftNow is the level of the last hour. `width`: bar width per unit of the model's variance. */
export function readTrendLevel(s) {
  const { n, stress, lift, odds } = s, blocks = blocksOf(s);
  lift.fill(1, 0, n);
  odds.fill(0, 0, n);
  s.liftNow = 1;
  if (!blocks.length) return;
  // Only the posterior rows need to survive across middles. Reuse the two scratch rows for the final mixture.
  const count = blocks.length, high = new Float64Array(count), low = new Float64Array(count);
  const rows = new Float64Array(count * MIDDLES.length), shares = new Float64Array(MIDDLES.length);
  let top = -Infinity, all = 0;
  for (let j = 0; j < MIDDLES.length; j++) {
    shares[j] = readAround(MIDDLES[j], blocks, high, low, rows, j * count);
    top = max(top, shares[j]);
  }
  for (let j = 0; j < shares.length; j++) {
    shares[j] = exp(shares[j] - top);
    all += shares[j];
  }
  for (let j = 0; j < shares.length; j++) shares[j] /= all;
  const probs = high, levels = low;
  let mean = 0, hours = 0;
  for (let t = 0; t < count; t++) {
    const block = blocks[t];
    let up = 0, level = 0;
    for (let j = 0; j < shares.length; j++) {
      const p = rows[j * count + t];
      up += shares[j] * p;
      level += shares[j] * (MIDDLES[j] + (2 * p - 1) * GAP);
    }
    mean += block.hours * level;
    hours += block.hours;
    probs[t] = up;
    levels[t] = level;
  }
  mean /= hours;
  for (let t = 0; t < count; t++) {
    const { from, hours: length } = blocks[t], up = probs[t];
    lift.fill(exp(levels[t] - mean), from, from + length);
    odds.fill(TRUST * max(-CERTAIN, min(CERTAIN, log(up / (1 - up)))), from, from + length);
  }
  if (!stress[n - 1]) s.liftNow = lift[n - 1];
}
