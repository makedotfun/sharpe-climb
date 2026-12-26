# ANCHOR_W 0.35 -> 0.50 (single-knob calibration)
Baseline: head aafda5b, without conditional fading.
Change: raise the anchor weight in strategy/index.js from 0.35 to 0.50. No other constants touched (MOM_DAMP, DRIFT_DECAY, OUTER_HEAD_W, RAW_HEAD_W unchanged).
Purpose: calibration only. Measure the official check's Delta-hat/SE for the anchor-weight direction on fresh paths before spending further checks.
Prior official reference:
- conditional fading (PR #85): public Delta +0.154 -> official 0.0258, SE 0.0263, t = -9.13.
Decision rule:
- official Delta-hat < 0.05: stop ANCHOR_W; pivot to execution/turnover diagnostics (BAND) or momentum/reversal structural change.
- 0.05 <= Delta-hat < 0.15: next single-knob ANCHOR_W = 0.60.
- Delta-hat >= 0.15: continue ANCHOR_W ladder.
- Never bundle MOM_DAMP or DRIFT_DECAY with ANCHOR_W.
