# Cost-aware parameter tuning

Grid search over the public samples (single-variable screen across all sleeves,
then greedy combination, drop-one and neighbourhood checks), keeping only
changes with positive paired delta at both 1x and 2x costs and in both sample
halves:

- execution.js: BAND 1.4 -> 3.4 (wider no-trade band), STEP_DAY 0.88 -> 1.08
- index.js: OUTER_HEAD_W 0.3 -> 0.5, COST_MULT 0.11 -> 0.14,
  MOM_DAMP 0.55 -> 0.45, ANCHOR_W 0.35 -> 0.45, PRIM_MOM 0.06 -> 0
- joint-book.js: AVERSION 38 -> 48, REFERENCE 55 -> 72
- challenger.js: DIAG_BETA 2.3 -> 1.6, OFF_SCALE 0.65 -> 0.85,
  CHAL_GAMMA 3.5 -> 2.5
- risk.js: DIAG_SHRINK 0.35 -> 0.2, COV_SHRINK 0.25 -> 0.4
- drift.js: SHADOW_CLIP 3.0 -> 2.2
- pair.js: LEVEL_SPREAD 0.018 -> 0.01

In-sample (32 public paths, head paired): Sharpe 6.70 -> 7.06, paired delta
+0.358 (SE 0.092), delta at 2x costs +0.383, turnover 0.93x head, mean gross
0.531. Both sample halves positive (+0.297 / +0.431). In-sample only; the
desk decides on fresh hidden paths, and parameters were selected on these
samples, so expect shrinkage out of sample.

Second pass (full single-variable scan of the seven touched files, greedy
combination, fine grid, neighbourhood checks): index.js QP_CAP 1.0 -> 1.8,
risk.js SYM_DEPTH_BETA 2.5 -> 3.75, challenger.js SP_TILT 5.0 -> 3.25,
drift.js SP_HL 24 -> 18, joint-book.js REFERENCE 55 -> 95.76,
pair.js SOL_WITNESS 1.5 -> 1.995. In-sample paired delta +0.519
(SE 0.108), delta at 2x costs +0.565, both halves positive
(+0.463 / +0.591), mean gross 0.542, turnover 0.92x head. Neighbourhood
perturbations of the six new parameters (+/-15%) stay in +0.47..+0.53.
Still selected on the public samples; expect shrinkage on hidden paths.
