# Tighter anchor book, lighter anchor momentum

Attempt 9 was refused with hidden delta +0.014. This attempt
keeps attempt 9's shrinkage (ANCHOR_W 0.30, MOM_DAMP 0.75,
QP_CAP 1.2) and joint-book constants, and changes two anchor
constants not touched in earlier attempts:

- `ANCHOR_GAMMA` 12.2 -> 13 (anchor book sized slightly
  more conservatively per unit of signal).
- `ANCHOR_MOM` 0.2 -> 0.15 (less momentum tilt inside the
  anchor book).

Stronger versions (ANCHOR_GAMMA 14-16) scored higher on
synthetic markets but failed the public 2x-cost check, so this
milder setting was chosen.

Validation:
- Public samples (in-sample): paired delta +0.040, delta at
  2x costs +0.009, gross 0.550, turnover 0.0029/h, rho 0.9981.
- Synthetic markets (48 paths x 5 scenarios): seed 42 mean
  paired delta +0.037, seed 777 mean +0.082.
