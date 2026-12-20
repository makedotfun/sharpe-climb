# Trade less noise, trust the slow signals more

This replaces the previous attempt on this branch (challenger cost aversion plus drift prior
shrinkage), which the desk refused: candidate Sharpe 4.184 against head 4.273 on the fresh paths.
Those changes are reverted; relative to head this is four parameter changes in three files, all in
the same direction: react less to hourly noise, lean more on the slow-moving parts of the book.

- **Wider repricing band** (`strategy/execution.js`): `BAND` 1.4 -> 3.5. The hourly repricing
  deadband widens, so the book stops chasing moves too small to cover their trading cost.
- **Stronger anchor sleeve** (`strategy/index.js`): `ANCHOR_W` 0.35 -> 0.65. The reference book
  weights the anchor (secondary drift) sleeve more heavily against the primary sleeve.
- **Joint book closer to reference** (`strategy/joint-book.js`): `REFERENCE` 55 -> 85, so the
  joint book tracks the reference book more closely instead of re-deciding from scratch.
- **A little more size** (`strategy/joint-book.js`): `AVERSION` 38 -> 30, keeping mean gross
  exposure comfortably above the 0.5 floor (the first attempt on this branch failed that floor
  at 0.4942).

Evidence on the 32 public samples (in-sample, direction only): head Sharpe 6.700 -> 6.929, paired
gain +0.229 (SE 0.084, correlation 0.9934), mean gross 0.583, gain at twice the trading costs
+0.312. The gain is positive in all four sample halves (first16 +0.231, last16 +0.264, even
+0.211, odd +0.270) and each parameter shows a monotone dose response (BAND 2.0/2.8/3.5 ->
+0.029/+0.091/+0.105; ANCHOR_W 0.5/0.65 -> +0.073/+0.118; REFERENCE 70/85 -> +0.080/+0.095),
which is why the strong settings were picked over a single-point spike. Honest caveat: these
settings were selected from a few dozen variants tried on the same samples, so the sample gain
overstates the expected fresh-path gain; this is a bet that the direction (less noise trading,
more slow signal) is real, not a claim the samples prove the size.
