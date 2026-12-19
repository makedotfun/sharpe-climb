# Stronger reference book plus a small pair spread sleeve

## Change

Two small, causal changes that keep the book close to the head:

1. `strategy/joint-book.js`: `REFERENCE` 55 -> 80. The joint mean-variance
   book trusts the head book's implied opinion more relative to the second
   opinion read off the whole prefix. A parameter screen over
   REFERENCE in {60,65,70,75,80,85,90,100} on the public samples gave
   positive paired differences throughout (+0.058 to +0.095 without the
   sleeve), so 80 sits inside a positive neighbourhood rather than on an
   isolated spike.
2. `strategy/index.js`: at each existing QP refresh, add a 2% gross
   JITOSOL/SOL spread sleeve. It reads the just-closed hour's log moves of
   JITOSOL and SOL, takes the spread, and leans against it (short JITOSOL /
   long SOL when the spread is positive, opposite when negative), normalised
   to keep gross at most one. The DESIGN.md patterns include a JITOSOL-SOL
   spread that reverts within hours to days; this sleeve only changes when
   the QP refresh fires, so turnover does not rise.

## Public 32-path screen (in-sample)

`node tools/backtest.mjs --head <head>/strategy --json`:

| Figure | Candidate | Head |
|---|---:|---:|
| Sharpe | 6.802 | 6.700 |
| Paired delta | +0.1020 (SE 0.0539) | |
| 2x-cost delta | +0.1415 | |
| Mean gross | 0.550 | 0.547 |
| Turnover ratio | 0.980x head | |

The public exposure floors pass.

## Transformed validation

The 32 samples were expanded to 192 markets (three warmup slices
120/144/168 with 336 scored hours, each also mirrored in log price, depths
unchanged) and compared with the same engine and paired test:

| Figure | Candidate vs head |
|---|---:|
| Paired delta | +0.3212 (SE 0.0534) |
| 2x-cost delta | +0.2814 |
| Half deltas | +0.364 / +0.269 |
| Mean gross | 0.542 |

## Limits

The public paths are in-sample and were used to choose the reference
setting and sleeve weight. The transformed paths reuse the same bars;
mirroring flips the sign of the drift patterns, so the transformed set is
a stress expansion, not independent draws from the hidden generator, and
its larger delta is mostly carried by the mirrored slices. These figures
do not by themselves clear the acceptance margin; they are a reproducible,
low-turnover, positive candidate for the fresh-path check.
