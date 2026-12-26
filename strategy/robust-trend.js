// Robust trend book: slow cross-sectional momentum, volatility targeting,
// per-name caps and a daily trade band. Plain JS, no I/O, no clock, no
// randomness. Interface matches strategy/index.js: createStrategy() ->
// { onBar(hour) } returning target weights on the 1e-6 grid, gross <= 1.
const SYMBOLS = ['CBBTC', 'FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];
const M = SYMBOLS.length;
const GRID = 1000000;
const REBALANCE_BARS = 24; // decide once a day; hold between decisions
const FAST = 168; // 1 week trend
const SLOW = 336; // 2 week trend
const VOL_HALFLIFE = 72; // hours, EWMA of squared hourly returns
const TARGET_HOURLY_VOL = 0.006; // portfolio vol target per hour
const MIN_GROSS = 0.55; // stay invested (check needs mean gross >= 0.5)
const MAX_GROSS = 0.95;
const NAME_CAP = 0.25; // per-symbol |weight| cap
const SMOOTH = 0.5; // blend toward new book: halves turnover each rebalance
const BAND = 0.01; // ignore weight changes smaller than this

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

// Demeaned log return over `win` bars, or null while warming up.
function demeanedReturn(closes, win) {
  const out = new Array(M).fill(null);
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < M; i++) {
    const a = closes[i];
    if (a.length > win) {
      out[i] = Math.log(a[a.length - 1] / a[a.length - 1 - win]);
      sum += out[i];
      cnt += 1;
    }
  }
  if (cnt < 2) return null;
  const mean = sum / cnt;
  for (let i = 0; i < M; i++) if (out[i] !== null) out[i] -= mean;
  return out;
}

export function createStrategy() {
  const closes = Array.from({ length: M }, () => []);
  const lastClose = new Array(M).fill(0);
  const ewmaVar = new Array(M).fill(0.0001); // ~1% hourly vol prior
  const decay = Math.pow(0.5, 1 / VOL_HALFLIFE);
  let book = new Array(M).fill(0);
  let bars = 0;

  function decide() {
    const fast = demeanedReturn(closes, FAST);
    const slow = demeanedReturn(closes, SLOW);
    if (fast === null && slow === null) return;
    // Score: trend per unit of volatility, shrunk with tanh so one wild
    // symbol cannot dominate. Slow trend counts double (less noise).
    const score = new Array(M).fill(0);
    let grossScore = 0;
    for (let i = 0; i < M; i++) {
      let trend = 0;
      let wsum = 0;
      if (fast !== null && fast[i] !== null) { trend += fast[i]; wsum += 1; }
      if (slow !== null && slow[i] !== null) { trend += 2 * slow[i]; wsum += 2; }
      if (wsum === 0) continue;
      trend /= wsum;
      const vol = Math.sqrt(Math.max(ewmaVar[i], 1e-8));
      // Trend filter: only trade direction the slow trend agrees with.
      const agree = slow === null || slow[i] === null || Math.sign(slow[i]) === Math.sign(trend);
      score[i] = agree ? Math.tanh(trend / (vol * Math.sqrt(FAST)) / 2) / vol : 0;
      grossScore += Math.abs(score[i]);
    }
    if (grossScore <= 0) return;
    // Volatility targeting: scale gross down when the book is volatile,
    // up (to the cap) when calm. Uses a diagonal vol estimate only,
    // deliberately ignoring fitted correlations (avoids overfitting).
    let portVar = 0;
    const raw = score.map((s) => s / grossScore);
    for (let i = 0; i < M; i++) portVar += raw[i] * raw[i] * ewmaVar[i];
    const portVol = Math.sqrt(Math.max(portVar, 1e-10));
    const gross = clamp(TARGET_HOURLY_VOL / portVol, MIN_GROSS, MAX_GROSS);
    const next = new Array(M).fill(0);
    for (let i = 0; i < M; i++) {
      const target = clamp(raw[i] * gross, -NAME_CAP, NAME_CAP);
      const blended = book[i] + SMOOTH * (target - book[i]);
      next[i] = Math.abs(blended - book[i]) < BAND ? book[i] : blended;
    }
    // Renormalise if caps/band pushed gross over the limit.
    let g = 0;
    for (let i = 0; i < M; i++) g += Math.abs(next[i]);
    if (g > 1) for (let i = 0; i < M; i++) next[i] /= g;
    book = next;
  }

  return {
    onBar(hour) {
      bars += 1;
      for (let i = 0; i < M; i++) {
        const c = hour.bars[SYMBOLS[i]].c;
        closes[i].push(c);
        if (closes[i].length > SLOW + 2) closes[i].shift();
        if (lastClose[i] > 0 && c > 0) {
          const r = Math.log(c / lastClose[i]);
          ewmaVar[i] = decay * ewmaVar[i] + (1 - decay) * r * r;
        }
        lastClose[i] = c;
      }
      if (bars % REBALANCE_BARS === 0) decide();
      const out = {};
      for (let i = 0; i < M; i++) {
        const q = Math.trunc(book[i] * GRID);
        if (q !== 0) out[SYMBOLS[i]] = q / GRID;
      }
      return out;
    },
  };
}
