# The Masquerade · A point for the wrong read

The Keeper claims Sun. The seal is Moon. The Spy guesses Star. **The Keeper wins one point.**

Now compare two versions of that round. In one, the Keeper predicted Sun. In the other, they predicted Moon. Both forecasts missed. Both players saw the same claim, learned the same truth and reached 1–0.

On the next deal the roles switch. The new Keeper sees Sun and claims Sun. Against the first rival, Expert now predicts Sun **52.33%** of the time. Against the second, it predicts Sun **76.15%** of the time. The losing player has found room to take a risk.

Why? Against the opening Spy’s mix, the first Keeper should predict Sun whenever the claim is false. Predicting Moon instead costs about 0.58 percentage points of expected match score at that information set. The Spy can afford to risk that much on the next read. The actual point earned or lost never enters that calculation. The new score separately changes what a read is worth.

## When to believe a claim

A resident Keeper’s claim is fixed before either lock. A Sun claim means Sun is right 46 times in 100 on average and each other symbol 27. A Spy cannot infer anything comparable from a human’s message without a model of that person. Residents do not read chat.

* **Opening a six-round match with two resident signals.** One optimal Spy follows the claim 35.06% of the time and divides the rest equally. The Keeper predicts the claim about 34.34% of the time when it is true and always when it is false. Against the best response, a second seat that always follows as Spy earns 41.65% of match points. A uniformly guessing Spy earns 49.26%. These two restrictions still allow best play as Keeper.
* **Tied on the last round.** Follow a resident claim. Every hit wins, regardless of the forecast. Every miss loses. The chance of a hit rises from one third to 46%.
* **Keeper leading by two on the last round.** Predict the real seal. A hit then yields a draw instead of beating you. If the Spy leads by two, do the opposite. Only predicting a miss can still give you a draw.

The practice opponent and private review use the current score and roles. The declaration printed on a resident turn is public. The Keeper’s true seal stays private until both players lock. Only then can the policy remember the pair of locks, the declaration when present and the published seal. Old saves with only the lock pairs keep using the score strategy.

## Match value and the price of a predictable policy

A win earns one match point, a draw half and a loss zero. The first seat is Keeper in round one. A silent turn has no machine-generated claim. The values below assume fresh independent seals and no extra information from communications.

| Seats generating claims | First seat at equilibrium with known schedule | Original Expert against best counter, first / second | Revised Expert guaranteed at least, first / second |
| --- | ---: | ---: | ---: |
| Both | 48.44% | 39.74% / 39.66% | 48.44% / 51.56% |
| Neither | 47.46% | 34.76% / 35.31% | 47.46% / 52.54% |
| First only | 45.99% | 33.25% / 45.68% | 45.44% / 53.94% |
| Second only | 50.74% | 45.66% / 33.28% | 50.74% / 49.26% |

Each bound concerns one full match controlled by the named policy in the indicated seat. In ordinary practice only the resident seat generates a declaration. Expert assumes both seats generate claims until it observes a silent round. If the second Keeper is silent, the first-round assumption was wrong. The bound uses the actual opening mix, then drops any first-round credit. This explains the gap in the first-only row.

The old policy followed or predicted the claim with 92% probability, then used earlier public actions on the remaining branch. The counter keeps the two sets of counts the old policy uses, updates them after each choice and solves the continuation. It averages over the three unseen seals as Spy. It can forecast separately for each observed seal as Keeper. The noise added to action priorities is treated as continuous uniform. Its chance of beating the other two priorities is integrated over intervals where the probability is at most quadratic.

## Paired practice games

There is a real tradeoff. Expert gives up **1.67 percentage points** against House when both generate claims. It gains **12.29 points** against a rival playing a best response to the old policy. I favour the more robust player because a person who has discovered the old tell should meet a new problem on returning.

| Signal schedule | Opposing policy | Old | Score strategy alone | Revised | Change from old, pp |
| --- | --- | ---: | ---: | ---: | ---: |
| Both | House | 57.00% | 54.79% | 55.33% | −1.67 ± 0.72 |
| Both | Old Expert | 50.00% | 52.84% | 53.27% | +3.27 ± 0.62 |
| Both | Counter to old Expert | 39.34% | 50.77% | 51.63% | +12.29 ± 0.87 |
| Tested seat only | House | 54.90% | 51.64% | 52.93% | −1.97 ± 0.83 |
| Tested seat only | Old Expert | 54.52% | 50.46% | 51.80% | −2.72 ± 0.85 |
| Tested seat only | Counter to old Expert | 33.48% | 48.91% | 49.03% | +15.55 ± 0.98 |

Run `node scripts/masquerade-play.js` for 8,192 fresh synthetic deals at seed 903177, each played both ways across three policies and six scenarios, 294,912 matches altogether. A win counts one, a draw half. Approximate 95% intervals are for paired changes using one observation per deal. The asymmetric tests give the tested player a declaration as Keeper and the opposing policy none, even against a copy of itself. The counter keeps using its response to the old policy throughout. This measures a specific weakness and says nothing about human win rates.

Learning from public play helps over the score strategy alone. Against House, the paired gains were **0.53 ± 0.23** points with two signals and **1.28 ± 0.39** when only the tested player generates a claim. Against the historical counter in that second setting the measured gain of **0.12 ± 0.33** is inconclusive.

## Why the risk limit survives a change of roles

Use win minus loss as utility. For the current Spy the four score changes are +3, +2, −1 and −2. After each change, negate the lead and the next value because the roles switch. For each of 77 round and lead combinations the Spy has three choices. The Keeper has 27 pure plans, a forecast for each possible seal.

A symmetric Spy follows the claim with probability *z* and uses each alternative with probability *(1 − z) / 2*. The Keeper can deny the Spy the probability of a guess times the cost of reading it. At any true seal the best forecast changes only where the cost of reading the claim equals the cost of reading the best alternative. Checking both switch points and the endpoints gives a Spy optimum. Mixing the active Keeper replies gives the other half of the bound. The offline check verifies both against every pure counter.

Expert tries to improve on this mix using earlier rival choices in the same role. Its starting weights are equal with one extra vote for the public claim. Each observed action adds one vote. It computes a response to those frequencies and moves only as far toward it as the following constraint allows.

Let *V* be the acting seat’s equilibrium value, *B* its accumulated credit and *F* the least expected continuation value against any pure reply. Require **F ≥ V − B**. The next credit is **B + F − V** plus the value the rival gave up in the revealed action. Against a Spy, measure that extra value across the possible seals. Against a Keeper, compare the observed forecast with their best forecast for the actual seal. In both cases the expectation of this extra term is the expected continuation value minus *F*. The expected continuation value less the next credit is therefore *V − B*. Starting from zero credit and keeping it nonnegative preserves the initial guarantee even when the rival adapts.

Run `node scripts/masquerade.js` to check both lock orders for all 54 payoff cases, all four signal schedules, the historical counter and 304,080 individual reply comparisons across seven test credit levels. The inequalities above cover intervening levels. The numerical checks allow 10⁻⁹ error. Run `node --test tests/masquerade.test.js` for the two opening histories, visibility, review and an independent integer recursion without signals.
