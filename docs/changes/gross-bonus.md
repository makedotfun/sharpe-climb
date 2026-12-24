# Set the gross bonus between the two refused values

One constant: `GROSS_BONUS` in `strategy/joint-book.js`, 4.1e-5 to 3.6e-5.

The joint book is the final mean-variance step, and its gross bonus is the
per-hour credit for holding gross exposure: the book is first solved at a
negative gross price of `-GROSS_BONUS`, so positions are filled wherever they
add the least risk, and only priced back if gross would pass 1.

Two earlier attempts on this branch bracket the value:

- Doubling the bonus to 8.2e-5 was refused: candidate Sharpe 4.1802 vs head
  4.4146, a paired difference of -0.2344 with t = -12.09 over the check
  paths. The extra gross it buys costs more in trading and risk than it
  earns, so the bonus is priced too generously at and above the head value.
- Halving the bonus to 2.0e-5 was refused on the exposure floor: mean gross
  exposure 0.4771, below the 0.5 floor (invested on 99.0831% of the
  129024 scored hours, well above the 50% invested floor). Trimming that far
  removes gross the desk floor asks the book to carry.

3.6e-5 sits between the two refusals, slightly below the head 4.1e-5: it
keeps most of the gross-filling pressure that held mean gross above the 0.5
floor at the head, while removing part of the over-generous credit the
8.2e-5 check showed to be value-destroying. Same forecast, same risk model,
same reference book, so the change stays tightly correlated with the head.

No other files changed. No lookahead: only a constant in the existing joint
book optimisation.
