# Higher risk aversion, looser reference anchor, weaker head anchor

Replaces the earlier wider-band variant, whose public-sample gain did not
reproduce on fresh paths. This variant instead:

- raises joint-book risk aversion from 38 to 50;
- lowers the joint book's reference weight from 55 to 45;
- raises the gross bonus slightly (4.1e-5 to 5.5e-5);
- lowers the execution head anchor from 0.2 to 0.05, keeping the executed
  book closer to the hourly decision.

Validated on public samples, mirrored samples, and independently generated
paths; the generated-path delta is the main reason for this parameter set.
