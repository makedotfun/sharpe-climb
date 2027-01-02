// Track changes in forecast strength and the direction of the reference
// trades. The reference keeps its own state even when our holdings differ.
import { settle, grossOf } from './descent.js';
import { SYMBOLS } from './universe.js';

const { abs, exp, log, max, min, sqrt, tanh, trunc } = Math;
const N = SYMBOLS.length;
const vector = () => new Float64Array(N);
const clip = (x, bound) => max(-bound, min(x, bound));
const GRID = 1e6;
const AIM = 0.092;

function liquidity() {
  const normal = vector(), width = vector(), quiet = vector(), flow = vector();
  let count = 0, sumSquares = 0;

  function observe(bars) {
    for (let i = 0; i < N; i++) {
      const b = bars[i];
      const span = log(b.h / b.l), body = log(b.c / b.o);
      width[i] = 0.5 * log(max(2e-7, 0.5 * span * span - 0.386 * body * body)) - normal[i];
      // A change between the previous close and this open is not intrabar flow.
      const change = log(b.c_depth[0] / b.o_depth[0]);
      sumSquares += min(0.12, abs(change)) ** 2;
      flow[i] += (clip(change / 0.034, 3.5) - flow[i]) / 5;
    }
    const ranked = width.slice().sort();
    const middle = (ranked[N / 2 - 1] + ranked[N / 2]) / 2;
    count++;
    for (let i = 0; i < N; i++) {
      const offset = clip(width[i] - middle, 1);
      normal[i] += offset / count;
      quiet[i] += (-offset / 0.27 - quiet[i]) / 6;
    }
  }

  function riskPrice() {
    const rms = sqrt(sumSquares / count / N);
    return 185 * exp(clip(0.25 * log(max(1e-8, rms) / 0.034), 0.55));
  }
  return { observe, flow, quiet, riskPrice };
}

// Express the forecast in units of own risk before comparing the 12 and
// 60 hour estimates. A change in the scale of risk alone is not momentum.
function forecast(state, reference, inputs, initial) {
  const { tide, own, currents, pred, costs } = inputs;
  const { book, held, a, trade, sigma, noise, fast, slow, orders, market } = state;
  for (let i = 0; i < N; i++) {
    const w = reference[SYMBOLS[i]] || 0;
    sigma[i] = sqrt(0.5 * (tide.own[i] + own.own[i]));
    const common = 0.92 * pred.mktP * pred.beta[i] ** 2;
    noise[i] = (1.32 * pred.varP[i] + 0.15 * common) * exp(clip(-0.16 * market.quiet[i], 0.85));
    const arithmetic = pred.mu[i] + 0.5 * (noise[i] + common);
    const observed = 0.33 * tide.drift[i] + 0.05 * own.drift[i] + 0.19 * own.nextDrift[i] + 0.61 * currents.drift[i];
    const drift = 0.7 * arithmetic + 0.3 * observed;
    const z = drift / max(1e-9, sigma[i]);
    if (initial) {
      fast[i] = z;
      slow[i] = z;
      book[i] = w;
      held[i] = 0.5 * w;
    }
    orders[i] = 0.82 * orders[i] + w - book[i];
    book[i] = w;
    slow[i] += (z - slow[i]) / 60;
    const revision = 0.1 * (fast[i] - slow[i]) + 0.01 * clip(25 * orders[i], 1);
    fast[i] += (z - fast[i]) / 12;
    // Price the eventual unwind, discounting trades towards the reference.
    trade[i] = costs[i] / 11 * exp(0.12 * market.quiet[i] + 0.2 * tanh(8 * abs(w) - 0.5));
    const carry = 0.08 * tanh(25 * (w - held[i])) - 0.18 * tanh(16 * held[i]);
    a[i] = drift + sigma[i] * (0.025 * market.flow[i] + revision) + trade[i] * carry;
  }
}

function priceRisk(state, pred) {
  const { Q, book, held, a, market, sigma, noise } = state;
  const risk = market.riskPrice();
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const common = 0.92 * pred.mktP * pred.beta[i] * pred.beta[j];
      let local = i === j ? noise[i] : 0;
      if ((i === 2 && j === 5) || (i === 5 && j === 2)) {
        local = 0.75 * pred.pairLink * sqrt(noise[i] * noise[j]);
      }
      const tracking = 100 * ((i === j ? sigma[i] ** 2 : 0) + 0.1 * common);
      const impact = 70 * local;
      Q[i * N + j] = risk * (local + 0.65 * common) + tracking + impact;
      a[i] += tracking * book[j] + impact * held[j];
    }
  }
}

export function createRevision() {
  const market = liquidity(), book = vector(), held = vector();
  const state = {
    market, book, held, a: vector(), trade: vector(), Q: new Float64Array(N * N),
    sigma: vector(), noise: vector(), fast: vector(), slow: vector(), orders: vector(),
  };
  let hours = 0, spent = 0;
  function decide(reference, inputs) {
    forecast(state, reference, inputs, hours === 0);
    priceRisk(state, inputs.pred);
    const pace = (spent + 6) / (hours * AIM + 6);
    const deviation = 0.00022 * pace ** 3 * exp(0.25 * clip((spent - AIM * hours) / 2, 2));
    const target = settle(held.slice(), state, deviation);
    if (!(grossOf(target) <= 1)) target.set(book);
    const distance = target.reduce((sum, x, i) => sum + abs(x - book[i]), 0);
    const room = max(0, 0.095 * (hours + 1) + 1.3 - spent);
    const fraction = min(1, min(0.4, room) / max(1e-9, distance));
    const answer = {};
    for (let i = 0; i < N; i++) {
      held[i] = book[i] + fraction * (target[i] - book[i]);
      const units = trunc(held[i] * GRID);
      spent += abs(units / GRID - book[i]);
      if (units) answer[SYMBOLS[i]] = units / GRID;
    }
    hours++;
    return answer;
  }
  return { observe: market.observe, decide };
}
