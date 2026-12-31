# A faster memory for the drifts

The head reads each path's drifts with a fading rate of 0.0005 an hour, so an hour from months ago still says
nearly as much about today's drift as yesterday's. This change keeps that slow reading and mixes in a share
(0.34) of a second reading of the same posterior at a fading rate of 0.009 an hour, a memory of days. The
same shortening is applied where the head estimates related quantities: the JITOSOL/SOL pair speed is weighed
with a 336-hour half-life, the trend phase is read as turning over 220 hours rather than 345, and execution
steps a little further toward its target with a weaker anchor to the head book.

On the 32 public sample paths this moves the head's book by about 0.089 on average and raises the Sharpe
ratio there; the samples are in-sample, so that number proves nothing by itself. The reason for the change is
that a drift, a phase and a pair speed are all quantities that themselves move, and an estimator that weighs
old hours almost as much as new ones is slow to notice.
