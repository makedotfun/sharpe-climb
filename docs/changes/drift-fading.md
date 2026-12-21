# Faster drift fading in the joint posterior

Regimes last days to weeks, so old hours should stop informing today's drift posterior sooner: FADING 0.0005 to 0.001 (weight half-life about a month). The first attempt faded ten times faster and also dropped the no-drift share, which shrank the book below the desk's mean-gross floor of 0.5 (0.4434); this revision keeps the milder fading and sizes the final book up 1.15x (capped at gross 1) so exposure clears the floor. Public samples: Sharpe 6.74 vs head 6.70, gross 0.588.
