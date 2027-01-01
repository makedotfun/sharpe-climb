# More risk aversion in the last two steps, half the distance price

The finished book passes through two mean-variance steps (`joint-step.js`, then
`reconcile.js`). Each earlier change leaned the book further toward the drift
readings; taken together the last steps now trade more than the drift pays for.
This change raises whole-book risk aversion in both steps and halves the price
charged per unit of distance from the reference, so the move budget is spent on
lower-risk departures instead of being rationed by distance alone:

- `strategy/joint-step.js`: `AVERSION` 190 -> 215, `AWAY` 0.000227 -> 0.000114.
- `strategy/reconcile.js`: `WHOLE` 135 -> 170, `RATE` 0.00157 -> 0.000785.

On the 32 public samples against head 7f07327 (in-sample; the check uses fresh
paths): Sharpe 20.13 -> 20.87, delta +0.744 (SE 0.142), book moved 0.0872 of
the 0.10 limit, mean gross 0.678, turnover 0.958x the head's, delta at doubled
costs +0.333, peek ic_hour -0.009. Both 16-path halves and even/odd halves are
positive (+0.88/+0.58 and +0.86/+0.63). Neighbouring settings (WHOLE 160-180,
AVERSION 215-240) gain similarly, so the gain is a plateau, not a spike.
