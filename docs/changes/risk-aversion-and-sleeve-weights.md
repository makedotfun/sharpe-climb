# More risk aversion in the joint book, less anchor sleeve, wider execution band

The joint book's risk aversion rises (AVERSION 38 -> 55) with a slightly
larger gross bonus (4.1e-5 -> 7.5e-5) to keep mean gross above the floor.
The baseline anchor sleeve's share of the reference book falls
(ANCHOR_W 0.35 -> 0.2) and the outer blend leans more on the challenger
(OUTER_HEAD_W 0.3 -> 0.22). The execution no-trade band widens
(BAND 1.4 -> 2.8).

Chosen on locally generated markets across several priors (pattern
strengths varied, sometimes zero), not on the public samples, where this
change is slightly negative. On fresh generated sets it gained in most
priors; it loses when no pattern is present.
