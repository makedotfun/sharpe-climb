# The depth of a pool shows a current in its token's own return

The head was built on the first markets. On the 32 samples of the second ones, every symbol's own return (the market move
taken out) carries a drift that comes and goes over a day or two:

- the autocorrelation of the own hourly returns, in units of their spread, is 0.07 after one hour and falls to 0.03 after
  25 to 48 hours, on every path, as from a hidden drift that forgets with a time constant of about 36 hours;
- the log depth of the symbol's own pool, around its own middle and with the common switches taken out, forgets at the same
  pace and foretells that drift: its correlation with the next hour's own return is about 0.12, for each of the eight
  symbols and on each of the 32 paths, using past hours only.

`flow.js` reads the drift from both. Given the depth, the rest of the drift is a hidden state filtered from the returns. The
strength of the drift and the share the depth tells differ from path to path, so a grid of both, down to almost no drift, is
weighed by how well it has foretold all eight symbols so far.

`tilt.js` moves the finished book towards it, by at most 0.09 in the sum of absolute weights in any hour, inside the gross
limit. Trades are picked one or two at a time by gain after cost and risk, and have to earn their cost within ten hours,
much less than the drift lasts, which keeps the turnover down.

The step sits behind the head's book and changes nothing in it, so more of the same signal can follow in later changes.
