# Reweight the sleeves, forget drift a little faster, scale the final book

This attempt replaces the earlier drift-strength version of this pull request, which the desk refused twice
(first the exposure floor at mean gross 0.4642, then `not_reproduced` at delta -0.3815 on fresh paths, though
the public samples read +0.33). Ablating that bundle on the public samples showed its mechanism (drift-strength
scaling, pool-impact cost adjustment) contributed about nothing (+0.02), so it is dropped. What remains is the
part that held up in ablation, kept deliberately small:

- The anchor sleeve's weight rises (ANCHOR_W 0.35 -> 0.5), the reference book leans more on the head book
  (OUTER_HEAD_W 0.3 -> 0.5), and the challenger's gamma eases (CHAL_GAMMA 3.5 -> 2.5).
- The drift phases forget a little faster (FADING 0.0005 -> 0.002 per hour), so the drift posterior weights
  recent weeks over the whole prefix.
- The final joint book is scaled up by 1.2 (capped at gross 1): the same composition at more gross, which
  keeps mean gross clear of the 0.5 floor on fresh paths.

Evidence (public backtester, 32 sample paths, candidate against head): Sharpe delta +0.168 (SE 0.082),
correlation 0.993, mean gross 0.607, invested share 0.994, double-cost delta +0.148. Both 16-path halves are
positive (+0.149 and +0.211). The samples are public and in-sample, so this is a sanity check, not a proof;
the desk's fresh paths decide.
