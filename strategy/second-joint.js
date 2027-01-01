// One more joint step, behind the head's own.
//
// The head's last step (`joint-step.js`) weighs one book against three readings
// of the own drifts and the feature model, then answers part of the way to it:
// a price on distance, a pace budget for that distance and a lean share all
// hold it back, because that step was itself one move-limited change. The book
// it hands over is therefore still short of the book its own readings justify.
//
// This step runs the same joint step a second time, with its own state, on the
// answer the first one gave, and answers 0.88 of the way from the book before
// both steps to the book after both. Mixing from the pre-step book (rather than
// from the head's answer) is what keeps the total move from the head inside the
// limit: the first step's departure is partly given back, the second step's is
// taken, and the distance goes where the readings, read twice, agree it earns
// most. Nothing new is estimated and no constant of the head is retuned; the
// only other change is in `joint-step.js`, where the departure aversion is
// halved (40 -> 20) so the two steps spread their distance over more symbols
// instead of concentrating it.
import { createJointStep } from './joint-step.js';
import { SYMBOLS } from './universe.js';

const SHARE = 0.88;
const GRID = 1000000;

export function createSecondJoint() {
  const first = createJointStep();
  const second = createJointStep();
  return (hour, answer, readings, costs) => {
    const once = first(hour, answer, readings, costs);
    const twice = second(hour, once, readings, costs);
    const out = {};
    for (const sym of SYMBOLS) {
      const before = answer[sym] || 0;
      const w = before + SHARE * ((twice[sym] || 0) - before);
      const q = Math.trunc(w * GRID) / GRID;
      if (q !== 0) out[sym] = q;
    }
    return out;
  };
}
