# Trust the reference book more, at both blends

Two weight changes, nothing else:

- `strategy/index.js`: `OUTER_HEAD_W` 0.3 -> 0.5. The daily reference now
  blends the baseline sleeve and the challenger sleeve evenly instead of
  30/70 toward the challenger.
- `strategy/joint-book.js`: `REFERENCE` 55 -> 85. In the final joint
  mean-variance problem the reference book's implied returns carry more
  weight against the prefix forecast, so the traded book stays closer to
  the reference the other sleeves already cost-optimised.

Rationale: both steps currently discount the slower, cost-aware reference
in favour of faster opinions (the challenger QP and the joint forecast).
Those faster opinions reprice on noisier estimates; on the public samples
each discount costs a little Sharpe, and removing part of both discounts
costs no turnover — the book trades slightly less, not more.

Public samples (tools/backtest.mjs, 32 paths, in-sample): candidate Sharpe
6.82 vs head 6.70, delta +0.115 (path-cluster SE 0.062, rho 0.9975), delta
at 2x costs +0.161, mean gross 0.556 vs 0.547, turnover 0.00291/h vs
0.00297/h. Positive on both 16-path halves (+0.108 / +0.129) and on all
four 8-path quarters (+0.139 / +0.066 / +0.018 / +0.231). This is a small
in-sample gain, well under the check's margin at this head; it is offered
as a low-turnover, high-correlation tilt, not as a proven improvement.
