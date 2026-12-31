# A more selective joint book, refilled through its least-risk legs, with a deviation-momentum tilt

The final mean-variance step (`strategy/joint-book.js`) is made more selective and given one more
reading of the price level:

- Risk aversion rises from 38 to 55 per unit of hourly variance, so a leg has to earn its place
  against a stricter variance charge.
- The gross bonus rises from 4.1e-5 to 6e-5 per hour and unit of gross, so the book the stricter
  charge shrinks is refilled where it adds least risk, keeping mean gross near the head's instead
  of drifting toward the exposure floor.
- Each symbol's log close is tracked against its own slow average (an EMA with a half-life of
  about 48 hours), demeaned across the eight symbols. The forecast's expected hourly return gains
  0.0002 per unit of that deviation: a symbol sitting above its slow average, against the
  cross-section, has tended to keep drifting that way, because the deviation is the integral of
  the recent drift read directly off the price level. Every closed hour updates the tracker,
  carried ones too.

Evidence. On the 32 public samples the candidate's Sharpe ratio is 6.80 against the head's 6.70
(Δ̂ +0.102, ρ 0.996, mean gross 0.540 against 0.547, turnover 1.03x); on the same samples mirrored
(log prices reflected, depths unchanged) the gain is +0.066. On two sets of 128 paths from a
generator of our own, fitted to the samples and to the constants the head itself encodes, the gains
are +0.13 and +0.07, with the double-cost gain positive on both. The samples alone prove nothing;
the change is the selectivity, the refill and the tilt together.
