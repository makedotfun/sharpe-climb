# Charge for leaving an expensive position

The joint portfolio can retain a small position because the next trade
is costly. In ordinary conditions reserve a quarter of a future exit cost against the direction
of the reference position. This is a local linear estimate around the
reference. It can be inaccurate on reversals. Keep the separate cost of
trading from the previous rounded portfolio, starting from cash.

The extra solve uses the existing coordinate descent with a blend of
four available drift readings. Broad market noise raises the price of
an immediate trade and discounts the longer-term exit reserve. A rise
in a symbol's own risk relative to its trailing 80-hour exponential
average narrows that symbol's no-trade band. Its diagonal
risk is the geometric mean of two variance estimates. A positive
JITOSOL/SOL residual covariance discourages counting both exposures as
independent. A quadratic tracking term and a price based on running
absolute distance discourage excessive movement. The latter targets an
average and does not guarantee a bound on an unseen path.

The constants were explored on public synthetic samples. Their results
are in sample. Verify the paired test, turnover, doubled costs and the
movement budget on the exact base before considering a desk check.
