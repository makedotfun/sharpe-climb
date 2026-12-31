# Let the finished book lean further towards the own drifts

`lean.js` prices the distance from the answer before it at RATE = 0.0065 an
hour per unit of the mean distance so far. That price was set when the step
was new; the own-drift reading behind it has since been credited at every
step towards it, and the price now leaves much of the signal unused. This
change lowers the price to 0.003 and changes nothing else, so the book takes
roughly twice the step towards the own drifts that it took before.

On the 32 public sample paths against head 4f3773c: Sharpe 10.67 to 11.77,
delta +1.098 (SE 0.184), the book moved 0.080 of the 0.10 limit, gross
0.868, turnover 1.04 times, delta +0.910 with costs doubled, and both halves
of the samples agree (+1.05/+1.15). Neighbouring prices behave monotonically
(0.005: +0.383, move 0.024; 0.004: +0.690, move 0.047; 0.002: +1.482 but
move 0.130, past the limit), so 0.003 keeps a safety margin under the move
limit on unseen paths. The samples are in-sample, so these numbers flatter
the change; the reason for it is that a price set for a first step is too
high once the signal behind the step has been shown to earn.
