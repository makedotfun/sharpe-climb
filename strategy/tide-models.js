// The models of the tide: how strong it is, and which shares of it the depth and the calm of a symbol tell. The rest of the
// tide is a hidden state that the returns reveal hour by hour. All models run side by side, and each counts by how well it has
// foretold the hours so far.
//
// The noise of an hour has fat tails (Student's t with FREEDOM degrees): a move far beyond the usual says little about the
// tide, so it is heeded less, both by the state and in the score of a model.
import { SYMBOLS } from './universe.js';

const M = SYMBOLS.length;
const MEMORY = Math.exp(-1 / 45);
const FRESH = 1 - MEMORY ** 2; // variance that an hour adds to a state of variance 1
const FREEDOM = 4;
const TRUST = 0.4; // of the evidence of an hour: neighbouring hours and symbols are not independent
const STRENGTHS = [0.04, 0.16, 0.28]; // of the tide, in own deviations of an hour
const DEPTH_SHARES = [0.2, 0.6], CALM_SHARES = [0.1, 0.4];

function makeModel(strength, deep, still) {
  const hidden = 1 - deep ** 2 - still ** 2;
  return { strength, deep, still, hidden, score: 0, state: new Float64Array(M), doubt: new Float64Array(M).fill(hidden) };
}

const makeModels = () => STRENGTHS.flatMap((s) => DEPTH_SHARES.flatMap((d) => CALM_SHARES.map((c) => makeModel(s, d, c))));

// One hour's moves, in units of their spread, against what a model expected of them.
function judge(model, moves, deeps, calms) {
  const { strength, deep, still, hidden, state, doubt } = model;
  let odds = 1;
  for (let i = 0; i < M; i++) {
    const total = 1 + strength * strength * doubt[i];
    const miss = moves[i] - strength * (deep * deeps[i] + still * calms[i] + state[i]);
    const far = 1 + miss * miss / (total * FREEDOM), heed = (1 + 1 / FREEDOM) / far;
    const gain = strength * doubt[i] / (1 / heed + strength * strength * doubt[i]);
    odds *= far * (far * far) * (far * far) * total; // far to the power of FREEDOM + 1
    state[i] = MEMORY * (state[i] + gain * miss);
    doubt[i] = MEMORY * MEMORY * (1 - strength * gain) * doubt[i] + FRESH * hidden;
  }
  model.score -= TRUST * Math.log(odds);
}

/** `learn` takes an hour's own moves with the depth and calm before it, `foretell` writes the tide after it to `out`. */
export function createTideModels() {
  const models = makeModels();

  function learn(moves, deeps, calms) {
    for (const model of models) judge(model, moves, deeps, calms);
  }

  function foretell(deeps, calms, out) {
    let best = -Infinity, weights = 0;
    for (const model of models) best = Math.max(best, model.score);
    out.fill(0);
    for (const { strength, deep, still, state, score } of models) {
      const weight = Math.exp(score - best);
      weights += weight;
      for (let i = 0; i < M; i++) out[i] += weight * strength * (deep * deeps[i] + still * calms[i] + state[i]);
    }
    for (let i = 0; i < M; i++) out[i] /= weights;
  }

  return { learn, foretell };
}
