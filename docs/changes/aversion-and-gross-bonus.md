# Moderate risk aversion in the joint book, gross kept up by the bonus

The joint book's risk aversion rises from 38 to 45, so the final book leans less hard on each opinion's implied returns; the gross bonus rises from 4.1e-5 to 6.15e-5 so mean gross exposure stays clear of the 0.5 floor instead of falling with the aversion.

A grid backtest picked aversion 45 with bonus 6.15e-5: on the public samples it gives Sharpe 6.76 at gross 0.573. The earlier aversion-55 version left too little gross headroom above the floor, so 45 keeps the shrinkage while preserving that headroom.

Fourth version (turnover reduction): to reduce turnover leverage, MOM_DAMP rises from 0.55 to 0.8 and the no-trade BAND widens from 1.4 to 2.2. On the public samples this gives Sharpe 6.87 versus 6.70 at head, with mean gross 0.576.
