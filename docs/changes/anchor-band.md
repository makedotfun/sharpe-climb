# Weight the anchor book more, trade less on noise

- `ANCHOR_W` 0.35 -> 0.65: the anchor sleeve (longer-horizon drift estimate)
  carries more of the reference book than the faster primary sleeve.
- `OUTER_HEAD_W` 0.3 -> 0.45 and `RAW_HEAD_W` 0.5 -> 0.7: the reference
  book is blended closer to the daily head book, less to the challenger.
- `MOM_DAMP` 0.55 -> 0.8: weekly momentum book changes more slowly.
- Execution `BAND` 1.4 -> 4: small target changes below 4x the per-unit
  cost are not traded, cutting noise turnover.

Rationale: slower, anchor-led book with a wider no-trade band pays less
cost and follows the slow drifts instead of hourly noise. Turnover is
slightly lower than head, so the double-cost check is not stressed.
