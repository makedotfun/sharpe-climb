# Increase the joint book's reference weight

Raise the covariance-metric reference weight from 55 to 100 in the final
joint-book optimization. Both the implied reference returns and their
matching risk penalty retain the same coefficient. This isolates how much
the final book trusts its reference rather than also changing drift,
execution timing, the trade band, or gross exposure rules.

On the 32 public sample paths against head `aafda5b`, after costs:

| Measure | Head | Candidate |
| --- | ---: | ---: |
| Sharpe | 6.7001 | 6.7794 |
| Mean gross exposure | 0.5466 | 0.5567 |
| Turnover per hour | 0.002970 | 0.002896 |

The paired Sharpe gain was +0.0793 at normal costs and +0.1391 at double
costs. The normal-cost gain did not clear the +0.3350 sample margin. The
public paths are in-sample; these results do not predict the desk verdict.
