# Estimate persistent market-factor drift

The joint forecast now estimates the market factor from the closed bars using
the fitted betas and conditional variances. It averages drift estimates over a
prior that includes no drift, discounts old observations, and downweights large
shocks. Half of the resulting factor forecast is added to the existing symbol
forecasts to limit overlap with their common component.

On the 32 public samples the candidate scored 6.792 against 6.700 for the head.
The gain of 0.091 is below the 0.335 margin, so this candidate does not pass the
public paired test. The double-cost gain was 0.135 and mean gross was 0.553.
The private check uses fresh paths and its result is unknown.
