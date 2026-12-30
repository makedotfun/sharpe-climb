# Cost-disciplined three-pattern book

Replace `strategy/index.js` with a from-scratch book built on the three
patterns the design names: reversion toward an EMA fair value (72h
half-life) over days, slow drift from a mid-vs-slow EMA slope, and the
JITOSOL/SOL spread reverting against its 36h EMA.

Trading discipline is the point: each symbol's hourly alpha is
soft-thresholded by its own round-trip cost (venue fee + 2 bps slippage
+ $10,000-reference pool impact from close depth) amortised over a 120h
horizon, so a signal that cannot pay for its trades earns no position.
Alpha is sized by inverse variance, demeaned across the universe,
capped per name, smoothed across daily rebalances, renormalised to 0.9
gross, and approached through a no-trade band that is wider on the
25 bps venues than on the 4 bps ones.
