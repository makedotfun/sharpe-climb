// How calm each symbol is against its own usual state, read from the width of its candles.
//
// A symbol's own volatility swells and fades within about a day, and while it is up the symbol tends to sink against the
// others; while it is low, the symbol tends to rise. The log width of the candle, less the median width of all symbols (the
// market's part), shows that state with much noise, so it is smoothed over a few hours and set around its own running middle.
import { SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const VOLATILITY = [0.24, 0.42, 0.16, 0.42, 0.47, 0.15, 0.18, 0.35]; // a year's, of the own part: where the middles start
const NARROWEST = 2e-7; // variance of an hour below which a candle says nothing
const BODY = 2 * Math.LN2 - 1; // Garman and Klass: variance from high, low, open and close
const FAR = 1; // most one candle may stand off its middle
const PRIOR_HOURS = 24; // weight of the starting middle
const FOLLOW = 0.25; // of a new candle in the smoothed width
const FADE = 0.05; // of the smoothed width in an hour
const UNIT = 0.255; // usual spread of the smoothed width
const MOST = 3;

const clip = (x, most) => Math.max(-most, Math.min(most, x));

function logWidth(bar) {
  const tall = Math.log(bar.h / bar.l), body = Math.log(bar.c / bar.o);
  return 0.5 * Math.log(Math.max(NARROWEST, 0.5 * tall * tall - BODY * body * body));
}

/** Returns a function from an hour's bars to the calm of every symbol, in units of its spread: above 0 is calmer than usual. */
export function createCalm() {
  const middle = Float64Array.from(VOLATILITY, Math.log), smooth = new Float64Array(M), calm = new Float64Array(M);
  let hours = PRIOR_HOURS;
  return (bars) => {
    if (bars.some((bar) => bar.filled)) return calm;
    const off = bars.map((bar, i) => logWidth(bar) - middle[i]), sorted = [...off].sort((a, b) => a - b);
    const common = (sorted[M / 2 - 1] + sorted[M / 2]) / 2;
    hours++;
    for (let i = 0; i < M; i++) {
      const wide = clip(off[i] - common, FAR);
      middle[i] += wide / hours;
      smooth[i] = (1 - FOLLOW) * (1 - FADE) * smooth[i] + FOLLOW * wide;
      calm[i] = -clip(smooth[i] / UNIT, MOST);
    }
    return calm;
  };
}
