# Wider execution band

## Rationale

Widen the execution band and raise the fee multiplier to cut turnover from small hourly deltas that cannot earn back fee+impact. This should help double-cost robustness: fewer, larger moves are less sensitive to a doubling of trading costs than frequent small adjustments whose expected gain is already marginal after fees and market impact.

## Parameter changes

In `strategy/execution.js`:

- `BAND`: 1.4 -> 1.8
- `FEE_MULT`: 1.25 -> 1.40

No other parameters or logic are changed.

## Validation

Local backtest not run. The desk 256-path check is the validator for this change.
