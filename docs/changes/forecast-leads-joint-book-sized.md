# Forecast leads the joint book, sized to stay invested

The joint book shrinks its forecast toward the reference book with
REFERENCE = 55 against AVERSION = 38, so the reference opinion carries
more weight than the strategy's own forecast. Lowering REFERENCE to 20
lets the forecast lead the book. On its own that also shrinks gross
exposure toward the floor, so AVERSION comes down from 38 to 24 at the
same time: the book sizes up enough to stay invested while following
the forecast more closely. Both constants live in strategy/joint-book.js;
nothing else changes.
