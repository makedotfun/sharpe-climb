# Let the joint step lean further towards the three drift readings

The last step in `joint-step.js` weighs one book against the tide, own-drift and currents readings, but two settings keep it close to the answer before it: the distance price `AWAY` (0.000227 per unit of distance) and `TRUST` (0.17), the weight of the returns for which the finished answer would already be the best book. The drift readings have been right often enough that the step is held back more than they justify.

This change lowers `AWAY` to 0.00006 and `TRUST` to 0.08, nothing else. The pace feedback in the refine stage still rations the mean distance, so the book stays inside one step.

Measured on the 32 public samples against the head (in-sample): Sharpe 19.05 to 19.68, delta +0.635 (SE 0.136), book move 0.088 of the 0.10 limit, delta at doubled costs +0.239, turnover 1.015x, positive on both 16-path halves (+0.753 / +0.515). Neighbouring settings behave monotonically: a higher distance price or trust gives less gain at less move, a lower one more gain at more move, so these values keep a safety margin under the move limit on unseen paths.
