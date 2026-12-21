# Reduce position churn outside stress

Keep the joint-book reference coefficient at 55. Replace the prior forecast multiplier with an inventory-dependent trading band. Outside stress, larger positions require more evidence to trade, especially to reverse. In stress, remove the inventory bias and increase the covariance penalty on the whole book by 25%.

Compared with aafda5b, the 32 public paths gained 0.045 Sharpe (SE 0.068, margin 0.335), or 0.026 at double costs. Mean gross was 0.528, invested share 99.4%, and turnover 0.968 times baseline. The local code gate passed.

On 128 held-out local simulations of 504 scored hours with varying drifts, volatility regimes and public depth estimates, Sharpe rose from 4.026 to 4.113 (SE of difference 0.055). The double-cost gain was 0.071. These are proxy simulations only. Neither local comparison cleared the paired improvement test.
