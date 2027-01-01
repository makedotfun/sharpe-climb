# Decide every four hours, and trust the reference book more

The joint book re-decides only every twelve hours (besides stress switches), so for most of the day it holds a book solved from a stale prefix even though the volatility and drift estimates update every hour. It also weights the reference book at 55 against its own forecast's 38.

This change decides every four hours instead of twelve, and raises the reference weight from 55 to 95. Nothing else changes.

Public samples (32 paths): Sharpe 5.43 for the head, 5.75 for this change, gain about 0.32 (SE 0.12), positive on both halves, still positive at double costs, turnover 1.03x, book move 0.088.
