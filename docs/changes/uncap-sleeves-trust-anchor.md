# Uncap the sleeves, trust the anchor

The reference sleeves were gross-capped at 1 inside their QPs and then
blended down again, so the book ran at ~0.55 gross. This change lets the
sleeve QPs concentrate (QP_CAP 8), weights the anchor sleeve and the
outer head blend up, stops penalising JITOSOL/SOL variance in execution
(JS_MULT 0.7), halves the synchronisation penalty, widens the execution
band, pulls the joint book closer to the reference, softens the
challenger risk aversion, and starts the stress state higher.

Public samples: Sharpe 6.70 -> 7.27, paired delta +0.57; mirrored and
time-shifted copies +0.47..+0.58. Mean gross 0.68, turnover 1.15x head,
gain larger at doubled costs.
