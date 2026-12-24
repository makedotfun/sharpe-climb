# Anchor/raw recalibration with cost-aware challenger tuning

Raises the anchor sleeve share and the raw-head blend, lowers challenger
risk aversion and its diagonal beta penalty, raises the joint book's
reference weight, the challenger cost multiplier, factor penalty and
residual weight, strengthens anchor depth beta, covariance shrinkage and
symbol depth beta, lowers anchor gamma and drift beta mix, narrows the
challenger band, widens the execution band, and steps fully on daily
execution. Each constant was moved in the direction that improved the
paired Sharpe delta on the public samples; the combined change is
positive on both 16-path halves, gross exposure stays above the floor,
and turnover does not rise.
