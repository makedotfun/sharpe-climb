# Join a second reading of the drifts, and nudge the finished book by both

- `strategy/currents.js` filters three hidden numbers a symbol together, hour by hour and without refits: a drift of its
  own that is forgotten over a day or two, the part of the pool's depth that has nothing to do with it, and the middle the
  depth returns to. An hour counts for less the wilder it was, by its own range and by the hours before it; the pull of the
  market on a symbol is learned along the path; and pairings of strength and tie are weighed by how well they foretell it.
  On the public samples, scaled on the other paths, the correlation with the next hour's own return is 0.105 for the drift
  of `drift-tilt.js`, 0.104 for this one and 0.107 for both together.
- `strategy/nudge.js` asks around the finished book what is best under both readings and the tilt's own risk, with the risk
  of the whole book paid for and not only that of the tilt. A strong pull back spreads the move over the symbols; a price
  and a ration on the distance keep it within one step on every path.
- `strategy/drift-tilt.js` hands its answer through it.
