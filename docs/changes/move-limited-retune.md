# Move-limited retune of the drift, anchor and execution constants

This change retunes constants in six strategy files and nothing else. The
direction is the one screened for the previous round (faster-fading drift
phases, a wider execution band, more weight on the anchor sleeve and on the
raw reference book, a joint book that prices more fill noise), scaled back so
the book stays close to the head: the mean sum of absolute weight differences
against the head is about 0.09 on the public samples and on mirrored,
permuted and shifted copies of them, inside the 0.10 limit.

In-sample figures against the current head, through the campaign engine:

- 32 public samples: Sharpe 7.18 against 6.70, gain +0.48, mean gross 0.52,
  turnover 0.90x the head, gain +0.55 with every cost doubled.
- Samples plus their mirrors (64 paths): gain +0.47, mean gross 0.52,
  gain +0.54 at double costs.
- Permuted, mirrored-permuted and shifted samples (128 paths): gain +0.30,
  mean gross 0.54, gain +0.37 at double costs.

All of it is in-sample on public paths; the desk decides on fresh paths.
