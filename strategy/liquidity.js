// Allocate the desired book across the market factor and the relative-value
// residual. Update once per portfolio decision, using the last closed pools.
const COST_BUDGET = 0.006; // one-way reference cost, including fees and both hops
const UPDATE = 0.08;
const LIQUIDITY_POWER = 0.3;
const MARKET_RESERVE = 0.25;

const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);

// A single shallow route should not set the scale for all markets. Aggregate
// costs geometrically, then smooth across decisions to avoid chasing pool noise.
function costLevel(costs) {
  const logs = costs.reduce((sum, cost) => sum + Math.log(Math.max(cost, 1e-8)), 0);
  return Math.exp(logs / costs.length);
}

export function createLiquidityAllocation() {
  let level = null;
  return (model, beta, costs) => {
    const current = costLevel(costs);
    level = level === null ? current : level + UPDATE * (current - level);
    const capacity = Math.max(0.65, Math.min(1.25, (COST_BUDGET / level) ** LIQUIDITY_POWER));
    const gross = model.reduce((sum, x) => sum + Math.abs(x), 0);
    const scale = Math.sqrt(0.8 / Math.max(0.35, gross));

    // Project onto beta. The costly relative-value sleeve gets the liquidity
    // multiplier alone. Keep a small additional slice of the model's market
    // exposure, which the optimizer has already penalized for common risk.
    const systematic = dot(model, beta) / Math.max(1e-8, dot(beta, beta));
    return model.map((x, i) => scale * (capacity * x + MARKET_RESERVE * systematic * beta[i]));
  };
}
