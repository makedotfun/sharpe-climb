# Wider band, stronger anchor, modest sleeve cap

Four constants, chosen for cross-fold consistency rather than maximum
in-sample gain:

- `execution.js`: BAND 1.4 -> 3.5 (trade less often around the target;
  turnover falls, so the gain survives doubled costs)
- `index.js`: ANCHOR_W 0.35 -> 0.8 (trust the anchor sleeve more)
- `index.js`: QP_CAP 1.0 -> 1.5 (modest sleeve gross cap lift, far from
  the uncapped regime)
- `joint-book.js`: REFERENCE 55 -> 68 (stay closer to the reference book)

Public samples: Sharpe 6.70 -> 7.03, delta +0.329, rho 0.993,
doubled-cost delta +0.376, turnover 0.975x. All four 8-path folds are
positive (+0.24 to +0.44) and +-20% parameter perturbations stay
positive in every fold.
