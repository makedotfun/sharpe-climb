// A cost-disciplined three-pattern book, written from the public contract.
//
// The design names three learnable patterns: prices reverting toward a
// moving fair value over days, slow drifts that persist for weeks, and a
// JITOSOL/SOL spread that reverts within hours to days. Each pattern gets
// one estimator here, and nothing trades unless its expected hourly alpha
// can pay its own round-trip cost amortised over the holding horizon:
// the venue fee plus slippage plus the reference-trade pool impact, read
// from each bar's close depth. Targets are smoothed across daily
// rebalances and approached through a no-trade band that is wider on the
// expensive venues, so turnover stays low where trading is dear.
const SYMBOLS = ['CBBTC', 'FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];
const FEE_BPS = [4, 25, 4, 25, 25, 25, 4, 25];
const M = SYMBOLS.length;
const JITO = 2;
const SOL = 5;
const GRID = 1000000;
const TARGET_GROSS = 0.9;
const NAME_CAP = 0.35;
const REBALANCE_HOURS = 24;
const STEP = 0.7;
const SMOOTH = 0.5;
const HORIZON = 120;
const PAIR_MULT = 1.6;

function emaAlpha(halflife) {
  return 1 - Math.pow(0.5, 1 / halflife);
}

function tradeCost(i, bar) {
  let impact = 0;
  for (const depth of bar.c_depth) {
    if (depth > 0) impact += 10000 / depth;
  }
  return (FEE_BPS[i] + 2) / 10000 + impact;
}

function grossOf(w) {
  let s = 0;
  for (let i = 0; i < M; i++) s += Math.abs(w[i]);
  return s;
}

export function createStrategy() {
  const fair = new Array(M).fill(null);
  const slow = new Array(M).fill(null);
  const mid = new Array(M).fill(null);
  const variance = new Array(M).fill(0.0004);
  const lastLp = new Array(M).fill(null);
  const book = new Array(M).fill(0);
  const targetEma = new Array(M).fill(0);
  const aFair = emaAlpha(72);
  const aSlow = emaAlpha(336);
  const aMid = emaAlpha(84);
  const aSpread = emaAlpha(36);
  let spreadEma = null;
  let n = 0;

  function observe(lp) {
    for (let i = 0; i < M; i++) {
      if (fair[i] === null) {
        fair[i] = lp[i];
        slow[i] = lp[i];
        mid[i] = lp[i];
      } else {
        const r = lp[i] - lastLp[i];
        variance[i] = 0.98 * variance[i] + 0.02 * r * r;
        fair[i] += aFair * (lp[i] - fair[i]);
        slow[i] += aSlow * (lp[i] - slow[i]);
        mid[i] += aMid * (lp[i] - mid[i]);
      }
      lastLp[i] = lp[i];
    }
    const spread = lp[JITO] - lp[SOL];
    if (spreadEma === null) spreadEma = spread;
    else spreadEma += aSpread * (spread - spreadEma);
    return spread;
  }

  function alphas(lp, spread, costs) {
    const alpha = new Array(M).fill(0);
    for (let i = 0; i < M; i++) {
      const vol = Math.sqrt(Math.max(variance[i], 1e-6));
      const deviation = lp[i] - fair[i];
      const slope = (mid[i] - slow[i]) / 252;
      alpha[i] = (-deviation / 72 + 0.6 * slope) * (0.02 / (0.02 + vol));
    }
    const pairDev = spread - spreadEma;
    alpha[JITO] += (-PAIR_MULT * pairDev) / 30;
    alpha[SOL] += (PAIR_MULT * pairDev) / 30;
    for (let i = 0; i < M; i++) {
      const hurdle = (2 * costs[i]) / HORIZON;
      if (alpha[i] > hurdle) alpha[i] -= hurdle;
      else if (alpha[i] < -hurdle) alpha[i] += hurdle;
      else alpha[i] = 0;
    }
    return alpha;
  }

  function targetFrom(alpha) {
    let mean = 0;
    for (let i = 0; i < M; i++) mean += alpha[i];
    mean /= M;
    const raw = new Array(M);
    for (let i = 0; i < M; i++) {
      raw[i] = (alpha[i] - mean) / Math.max(variance[i], 2.5e-5);
    }
    const gross = grossOf(raw);
    if (gross <= 0) return null;
    const target = new Array(M);
    for (let i = 0; i < M; i++) {
      const scaled = (TARGET_GROSS * raw[i]) / gross;
      target[i] = Math.max(-NAME_CAP, Math.min(NAME_CAP, scaled));
    }
    for (let i = 0; i < M; i++) {
      targetEma[i] = SMOOTH * targetEma[i] + (1 - SMOOTH) * target[i];
    }
    const smoothed = targetEma.slice();
    const smoothedGross = grossOf(smoothed);
    if (smoothedGross > 0.05) {
      for (let i = 0; i < M; i++) smoothed[i] *= TARGET_GROSS / smoothedGross;
    }
    return smoothed;
  }

  function answer() {
    const gross = grossOf(book);
    const scale = gross > 1 ? 1 / gross : 1;
    const out = {};
    for (let i = 0; i < M; i++) {
      const q = Math.trunc(book[i] * scale * GRID);
      if (q !== 0) out[SYMBOLS[i]] = q / GRID;
    }
    return out;
  }

  return {
    onBar(hour) {
      n += 1;
      const lp = new Array(M);
      const costs = new Array(M);
      for (let i = 0; i < M; i++) {
        const bar = hour.bars[SYMBOLS[i]];
        lp[i] = Math.log(bar.c);
        costs[i] = tradeCost(i, bar);
      }
      const spread = observe(lp);
      if (n >= 48 && n % REBALANCE_HOURS === 0) {
        const target = targetFrom(alphas(lp, spread, costs));
        if (target !== null) {
          for (let i = 0; i < M; i++) {
            const delta = target[i] - book[i];
            const band = FEE_BPS[i] > 10 ? 0.01 : 0.004;
            if (Math.abs(delta) >= band) book[i] += STEP * delta;
          }
        }
      }
      return answer();
    },
  };
}
