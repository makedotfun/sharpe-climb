// Execution inertia (v1): the head's weekly cross-sectional reversal target, reached slowly.
//
// The target is the head's own: each symbol's return over the last 168 hours, less the
// cross-sectional mean, bought when below the mean and sold when above, dollar-neutral,
// gross 1 (strategy/reversal.js). What changes is only how the book moves toward it:
// the head jumps to the new target every day and pays the whole cost of the jump; this
// book moves a third of the way there, skips symbols whose target barely moved, and
// never trades more than 0.15 of weight in one day. The signal is untouched; only the
// execution is lazier, so the book stays close to the head's while paying far less.
import { reversalTargets, towardZero } from './reversal.js';
import { SYMBOLS } from './universe.js';

/** The reversal's lookback: one week of hourly closes. */
export const LOOKBACK_HOURS = 168;
/** The rebalance: the bar whose close is a whole UTC day (t, in ms, a multiple of a day). */
export const DAY_MS = 86400000;
/** How far the book moves toward the target at one rebalance. */
export const STEP = 0.3;
/** A symbol whose target moved less than this keeps its weight for the day. */
export const DEADBAND = 0.04;
/** The most total weight one rebalance may trade. v2: 0.30 — the v1 cap of 0.15 bound the book
 *  to ~28% of the head's daily move, so the book lagged too far and the return correlation
 *  with the head fell to 0.77, inflating the paired-test SE. 0.30 lets the book track the
 *  head better while still cutting turnover by roughly half; 0.60 showed no further gain. */
export const MAX_DAILY_TRADE = 0.3;

/**
 * One lazy step from `current` toward `target`: each symbol moves STEP of its gap,
 * symbols inside the deadband stay put, and the whole day's trade is capped at
 * MAX_DAILY_TRADE. The result is rounded toward zero on the 1e-6 grid, and scaled
 * down if the gross would pass 1 (rounding toward zero alone can only shrink it).
 */
function stepToward(current, target) {
  const deltas = {};
  let total = 0;
  for (const symbol of SYMBOLS) {
    const gap = (target[symbol] ?? 0) - (current[symbol] ?? 0);
    if (Math.abs(gap) < DEADBAND) continue;
    const move = STEP * gap;
    deltas[symbol] = move;
    total += Math.abs(move);
  }
  const scale = total > MAX_DAILY_TRADE ? MAX_DAILY_TRADE / total : 1;
  const next = {};
  let gross = 0;
  for (const symbol of SYMBOLS) {
    const weight = towardZero((current[symbol] ?? 0) + scale * (deltas[symbol] ?? 0));
    if (weight !== 0) next[symbol] = weight;
    gross += Math.abs(weight);
  }
  if (gross > 1) {
    const shrink = 1 / gross;
    for (const symbol of Object.keys(next)) {
      const weight = towardZero(next[symbol] * shrink);
      if (weight === 0) delete next[symbol];
      else next[symbol] = weight;
    }
  }
  return next;
}

export function createStrategy() {
  const closes = new Map(SYMBOLS.map((symbol) => [symbol, []]));
  let book = {};
  let started = false;
  return {
    onBar(hour) {
      for (const symbol of SYMBOLS) {
        const bar = hour.bars[symbol];
        if (bar === undefined) continue;
        const held = closes.get(symbol);
        held.push(bar.c);
        if (held.length > LOOKBACK_HOURS + 1) held.shift();
      }
      if (!started || hour.t % DAY_MS === 0) {
        const moves = [];
        for (const [symbol, held] of closes) {
          if (held.length >= 2) moves.push({ symbol, move: held[held.length - 1] / held[0] - 1 });
        }
        const target = reversalTargets(moves);
        if (Object.keys(target).length > 0) {
          book = stepToward(book, target);
          started = true;
        }
      }
      return { ...book };
    },
  };
}
