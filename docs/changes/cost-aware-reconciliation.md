# Pricing departures from the reference across market conditions

The reference portfolio keeps all its own state. A second book trades against that reference using only closed bars. It follows each pool's log depth relative to a running centre after removing large changes common to the entire market. It also tracks relative intrabar variance and the part of recent returns left over after two robust market refits. This signal supplements the existing drift estimates.

The new feature model is more useful here for pricing risk than for assigning expected returns. I give its arithmetic return estimate a third of the weight and its covariance estimate 77 percent. That estimate includes the linked residuals of two pools. Slower individual variances and common loadings set a separate penalty for leaving the reference, so revising the risk forecast does not automatically reprice tracking error.

A variance-scaled quadratic penalty discourages large orders from my previous holdings. The linear fee term still gives an exact no-trade interval. I allow for continuation of recent trades in the reference and the expense of eventually unwinding a position. The initial trading centre is 40 percent of the reference.

The path controller now distinguishes high common risk from a strong, invested reference. Smooth a log variance measure and the gross of the reference for up to 60 hours. Raise the price of departures when market risk is high or reference exposure is low. This price rises with realised distance as well. Charge less for tracking error in the quadratic term so that a trade with a clear advantage can survive the linear distance penalty.

The rule limits the mean of the book differences over all scored hours and paths. I target 0.091 with this price and keep a separate ceiling of 0.14 on the mean of a single full path before rounding. This allocates more room to paths with larger opportunities and does not guarantee the overall limit on unseen paths.

Against 7735d7ce the public sample goes from 19.049 to 20.130. Turnover is 1.047 times the reference and the gain at double cost is 0.532. Mean distance is 0.09261. In one group of eight paths the distance exceeds 0.10 and the gain at double cost is negative. The public paired statistic of 0.598 on all paths misses the critical value of 4.216.

I tried many variants on these samples and on my own simulated markets. In an additional local test of 256 new paths the prototype gained 1.293, compared with 1.146 for my previous policy at the same reference. Mean distance was 0.0949. Different market assumptions can give different results.
