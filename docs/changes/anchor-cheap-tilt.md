# Anchor sleeve at full weight, cheap-venue tilt

The baseline book blended the anchor sleeve at 35% with the primary drift
sleeve. On the public samples the anchor sleeve is the stronger of the two at
every blend weight, so this change gives it the whole baseline book
(`ANCHOR_W = 1`) and leans the outer blend a little further toward the
baseline (`OUTER_HEAD_W` 0.3 to 0.4, `RAW_HEAD_W` 0.5 to 0.35).

It also tilts every quantised book 15% toward the Orca-venue symbols
(CBBTC, JITOSOL, WETH), whose fee is 4 bps against the Raydium pools' 25 bps:
the same opinion held where trading it is cheaper.

Supporting retunes, each positive on both sample halves on its own:
challenger risk aversion down (`CHAL_GAMMA` 3.5 to 2.5) with a stronger
JITOSOL-SOL pair tilt (`SP_TILT` 5 to 8 in the challenger, 1.2 to 2.4 in
drift), a wider execution band (1.4 to 2.2), and a joint book that trusts the
reference more (`REFERENCE` 55 to 80), weights long-run variance more
(`LONG_RUN` 0.75 to 0.9) and is more risk averse (`AVERSION` 38 to 55).

Public samples (tools/backtest.mjs, 32 paths): Sharpe about 7.10 against the
head's 6.70, paired delta about +0.40, positive in all four 8-path quarters,
gross about 0.59, turnover about the head's, delta at double costs about
+0.43.
