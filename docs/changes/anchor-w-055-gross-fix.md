# ANCHOR_W 0.50 -> 0.55: gross floor fix, same calibration direction

Baseline: PR #120 branch anchor-w-050-clean, head 1780a14, ANCHOR_W=0.50.
Desk result: test_failed, mean gross exposure 0.4981 < 0.5 floor (short by 0.0019), invested 99.1265%. No official Delta-hat/SE was produced.
Change: raise ANCHOR_W in strategy/index.js from 0.50 to 0.55. No other constants touched. Never bundle MOM_DAMP, DRIFT_DECAY, or execution BAND.
Purpose: lift mean gross exposure comfortably above 0.5 (target ~0.51-0.52) while keeping the same anchor-weight calibration direction, so the official Delta-hat/SE for ANCHOR_W can finally be measured.
Decision rule:
- official Delta-hat < 0.05: stop ANCHOR_W family; pivot to momentum/reversal structural change (PR #2 direction).
- 0.05 <= Delta-hat < 0.15 and double-cost Delta > 0: next single-knob ANCHOR_W = 0.60.
- Delta-hat >= 0.15 and double-cost Delta > 0: continue ANCHOR_W ladder, one knob at a time.
- Never bundle MOM_DAMP, DRIFT_DECAY, or execution BAND with ANCHOR_W.
