# More risk aversion in the final layers

The last steps each lean towards their own drift reading, and together they leave the book
more exposed than any one of them intends. This change raises the whole-book risk aversion
in the final reconciliation (135 to 162), the joint step (190 to 260) and the nudge
(70 to 130), lowers the reconciliation's distance price (0.00157 to 0.0012) and tracking
penalty (102 to 70), and lets the joint step lean a little further (0.75 to 0.88).

On the 32 public sample paths against head 7f07327: Sharpe 20.13 to about 20.80
(delta about +0.67), mean book move about 0.089, mean gross about 0.67, turnover about
0.94x the head, and the gain stays positive at double costs (about +0.24). The gain is
positive in both halves of the samples and in each quarter of eight paths. These are
in-sample figures and prove nothing about the check's paths.
