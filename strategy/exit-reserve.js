// Price a fraction of the eventual unwind as well as the trade into a position.
// The unmodified joint step keeps its own history. Only the book below pays the
// cost of trading from our last actual target, initially cash.
import { distance, grossOf, settle } from './descent.js';
import { JITOSOL, SOL } from './pair.js';
import { SYMBOLS } from './universe.js';

const N = SYMBOLS.length;
const RISK = 185;
const TRACK = 200;
const PAYBACK = 14;
const RESERVE = 0.25;
const PAIR = 0.34;
const BUDGET = 0.094;
const PRIOR = 180;
const PRICE = 0.00023;

// Demand more evidence for trading into broad noise. When one asset's own
// risk rises faster, let it clear the no-trade band sooner.
function costModel() {
  const usual = new Float64Array(N);
  return (tide, own, variance, fees) => {
    const market = Math.sqrt((tide.market + own.market) / 0.0001);
    const noise = Math.sqrt(Math.max(0.25, Math.min(4, market)));
    const trade = fees.map((fee, i) => {
      const level = 0.5 * (own.own[i] + tide.own[i]);
      usual[i] = usual[i] ? usual[i] + (level - usual[i]) / 80 : level;
      return fee / PAYBACK * noise * (usual[i] / variance[i]) ** 0.25;
    });
    return { trade, noise };
  };
}

// Keep both market factors positive semidefinite. Combine the diagonal
// estimates in log space, with a shared residual for the two SOL exposures.
function curvature(tide, own, variance) {
  const matrix = new Float64Array(N * N);
  const shared = 0.25 * RISK;
  for (let i = 0; i < N; i++) {
    const one = 0.7 * shared * tide.market * tide.betas[i];
    const two = 0.3 * shared * own.market * own.beta[i];
    for (let j = 0; j <= i; j++) {
      const value = one * tide.betas[j] + two * own.beta[j];
      matrix[i * N + j] = matrix[j * N + i] = value;
    }
    matrix[i * (N + 1)] += (RISK + TRACK) * variance[i];
  }
  const link = PAIR * RISK * Math.sqrt(variance[SOL] * variance[JITOSOL]);
  matrix[SOL * N + JITOSOL] += link;
  matrix[JITOSOL * N + SOL] += link;
  return matrix;
}

export function createExitReserve() {
  const priceTrades = costModel();
  let held = new Float64Array(N);
  let spent = PRIOR * BUDGET;
  let hours = PRIOR;
  return (reference, tide, own, flow, fees) => {
    const book = SYMBOLS.map(name => reference[name] || 0);
    const variance = book.map((_, i) => Math.max(1e-12, Math.sqrt(tide.own[i] * own.own[i])));
    const { trade, noise } = priceTrades(tide, own, variance, fees);
    const a = book.map((weight, i) => {
      const unwind = RESERVE * fees[i] * Math.sign(weight) / (PAYBACK * noise);
      const signal = 0.5 * flow[i] + 0.35 * tide.drift[i] + 0.09 * own.drift[i] + 0.06 * own.nextDrift[i];
      return signal - unwind + TRACK * variance[i] * weight;
    });
    const problem = { a, trade, held, book, Q: curvature(tide, own, variance) };
    const price = PRICE * (spent / (BUDGET * hours)) ** 2;
    const next = settle(held.slice(), problem, price);
    if (!next.every(Number.isFinite)) {
      held = Float64Array.from(book);
      hours++;
      return reference;
    }
    const units = 1000000 / Math.max(1, grossOf(next));
    held = next.map(x => Math.trunc(x * units) / 1000000);
    spent += distance(held, book);
    hours++;
    const answer = {};
    SYMBOLS.forEach((name, i) => { if (held[i]) answer[name] = held[i]; });
    return answer;
  };
}
