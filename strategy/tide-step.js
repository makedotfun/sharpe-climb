// The last step of a book: towards the tides (tide.js), spread over many symbols and sized by how restless each one is now.
//
// Leaving the book before it costs three times: the trade, a price on every unit of distance (so that distance is used in the
// hours in which it earns most), and the risk of the departure itself. That last one grows with the square of each symbol's
// departure, so many small departures are preferred to a few large ones, and the step's own ups and downs stay small.
import { createTide } from './tide.js';
import { SYMBOLS } from './universe.js';

const { abs, min, trunc } = Math;
const M = SYMBOLS.length;
const REACH = 0.14; // most distance in any hour; the price below keeps the mean well under it
const DISTANCE_PRICE = 4e-4; // an hour, for a unit of weight away from the book before
const DEPARTURE = 300; // aversion to the own variance of the departure
const AVERSION = 110; // to the variance of the whole book
const OWN_AHEAD = 1.2, MARKET_AHEAD = 1.1; // variance to come per unit of the measured one
const EARN_HOURS = 10; // in which a trade has to earn its cost
const SIZES = [0.01, 0.005, 0.0025];
const MOST_TRADES = 80;
const SURE = 1e-9;
const UNITS = 1e6;
const TICKETS = 2 * M; // a sale and a purchase in each symbol

const distance = (a, b) => a.reduce((sum, x, i) => sum + abs(x - b[i]), 0);
const grossOf = (w) => w.reduce((sum, x) => sum + abs(x), 0);

/** `step` takes a closed hour, the cost of a unit traded in each symbol and the answer so far; returns the answer moved. */
export function createTideStep() {
  const tide = createTide();
  const held = new Float64Array(M), departure = new Float64Array(M);
  const gains = new Float64Array(TICKETS), pulls = new Float64Array(TICKETS), strides = new Float64Array(TICKETS), swells = new Float64Array(TICKETS);
  let base = held, w = held, costs = held, reach = 0, gross = 0, exposure = 0;

  // Last hour's departure on this hour's book, cut to the limits.
  function begin() {
    const share = min(1, REACH / (grossOf(departure) + SURE));
    w = Float64Array.from(base, (x, i) => x + share * departure[i]);
    const over = grossOf(w);
    if (over > 1) w = w.map((x) => x / over);
    if (distance(w, base) > REACH) w = Float64Array.from(base);
    reach = distance(w, base);
    gross = grossOf(w);
    exposure = w.reduce((sum, x, i) => sum + tide.betas[i] * x, 0);
  }

  // What an hour of trade d in symbol i is worth, with the book's market exposure at e.
  function worth(i, d, e) {
    const from = w[i], to = from + d, off = from - base[i], own = tide.own[i];
    const risk = OWN_AHEAD * own * (to * to - from * from) + MARKET_AHEAD * tide.market * tide.betas[i] * d * (2 * e + tide.betas[i] * d);
    const away = DISTANCE_PRICE * (abs(off + d) - abs(off)) + 0.5 * DEPARTURE * own * d * (2 * off + d);
    const paid = (costs[i] / EARN_HOURS) * (abs(to - held[i]) - abs(from - held[i]));
    return tide.drift[i] * d - 0.5 * AVERSION * risk - away - paid;
  }

  const further = (i, d) => abs(w[i] + d - base[i]) - abs(w[i] - base[i]);
  const larger = (i, d) => abs(w[i] + d) - abs(w[i]);
  const fits = (r, g) => r <= REACH + SURE && g <= 1;

  function apply(i, d) {
    reach += further(i, d);
    gross += larger(i, d);
    exposure += tide.betas[i] * d;
    w[i] += d;
  }

  // The best trade of one size, alone or with a second one in another symbol (a pair counts half: twice the turnover). Two
  // trades gain what each gains alone, less the market risk they share.
  function bestTrade(size) {
    const shared = AVERSION * MARKET_AHEAD * tide.market;
    let first = -1, second = -1, most = SURE;
    for (let n = 0; n < TICKETS; n++) {
      const i = n >> 1, d = n & 1 ? size : -size;
      gains[n] = worth(i, d, exposure);
      pulls[n] = tide.betas[i] * d;
      strides[n] = further(i, d);
      swells[n] = larger(i, d);
      if (gains[n] > most && fits(reach + strides[n], gross + swells[n])) { most = gains[n]; first = n; }
    }
    for (let n = 2; n < TICKETS; n++) {
      for (let o = 0; o < n - (n & 1); o++) {
        const both = 0.5 * (gains[n] + gains[o] - shared * pulls[n] * pulls[o]);
        if (both > most && fits(reach + strides[n] + strides[o], gross + swells[n] + swells[o])) { most = both; first = n; second = o; }
      }
    }
    if (first < 0) return false;
    apply(first >> 1, first & 1 ? size : -size);
    if (second >= 0) apply(second >> 1, second & 1 ? size : -size);
    return true;
  }

  function settle() {
    let left = MOST_TRADES;
    for (const size of SIZES) while (left > 0 && bestTrade(size)) left--;
  }

  function step(hour, costNow, answer) {
    const bars = SYMBOLS.map((s) => hour.bars[s]), out = {};
    tide.observe(bars);
    base = Float64Array.from(SYMBOLS, (s) => answer[s] || 0);
    costs = costNow;
    begin();
    settle();
    for (let i = 0; i < M; i++) {
      const units = trunc(w[i] * UNITS);
      departure[i] = w[i] - base[i];
      held[i] = units / UNITS;
      if (units !== 0) out[SYMBOLS[i]] = units / UNITS;
    }
    return out;
  }

  return { step, tide };
}
