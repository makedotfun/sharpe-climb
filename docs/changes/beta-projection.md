# Rotate the reference book using a beta-neutral target

The market direction is already represented in the reference portfolio. Giving a volatile token a large additional position can unintentionally amplify that direction. This change uses the flow estimate to rotate weights across tokens while removing the market component of the proposed rotation.

## Target

The flow mean keeps 84% of its previous value each hour. For each token, subtract 85 times its own hourly variance times its reference weight. This reduces the incentive to add to an existing position when its risk is high. Let D be a diagonal matrix with entries proportional to inverse own volatility, b the vector of market betas and s the resulting signal.

    score = D s
    rotation = score - D b (b' score) / (b' D b)

Taking the dot product with b gives zero. Scaling the entire rotation preserves that property. Cap its gross weight at 0.135 and reduce it proportionally when its unscaled gross falls below 0.006. Add the result to 95% of the reference book.

## Execution

Keep the previous filtered target inside the new trading interval, moving to the nearest edge only when outside. The half-width is 1.2 times estimated trading cost times the corresponding diagonal entry of D. Apply the gross cap and truncate toward zero on the micro-weight grid. Filtering and rounding can reintroduce some beta. The entire portfolio retains market exposure.

The projection is a single closed-form calculation. This change can run on the reference tree alone. It does not depend on the separate trade-netting proposal.

## Limits

The distance check measures the final difference from the reference, so the rotation cap alone does not ensure acceptance. An AI coding agent developed and tested the change and used the public synthetic paths to select settings. All reported sample results are in-sample.
