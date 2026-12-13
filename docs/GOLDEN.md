# Golden Mean · when to turn down the exact answer

You have **5, 5, 5**. The target is **32**. Choose a pair of ones or a pair of fours. Both players make their choice in secret. If they choose the same pair, both lose the bonus.

| Your hand | Best expression, working left to right | Error |
| --- | --- | ---: |
| No bonus | 5 × 5 + 5 = 30 | 2 |
| Two ones | 5 × 5 + 5 + 1 + 1 = 32 | 0 |
| Two fours | 5 × 5 + 4 + 4 = 33 | 1 |

**Try taking the fours.** They turn a miss into an exact hit on 607 of the 729 possible starting rolls. Often the other player wants them badly enough to accept a block. Against a rival playing the strategy below, a successful block can be worth more than your exact answer.

## Checking the block

Suppose the match is tied going into the last round. Consider a rival who takes ones on these nine sorted hands and fours on every other hand.

```text
348 358 448 458 477 478 479 489 499
```

That gives just 45 rolls out of 729 on which they take the ones. Count every ordered roll once, give bonuses only on a split and compare the best expressions. Smaller errors win. For equal errors, fewer digits win. Equal error and length score nothing.

| Holding 5, 5, 5 | Win | Tie | Loss | Points, half for a tie |
| --- | ---: | ---: | ---: | ---: |
| Claim the ones | 46 | 3 | 680 | 6.52% |
| Claim the fours | 312 | 152 | 265 | 53.22% |

The surprise is how often a perfect five-digit answer loses to a **shorter** perfect answer. The rival's choices above form one equilibrium when both follow them. The [integer check](../scripts/golden.js) tries both claims at each of the 165 possible sorted hands for each side. Each prescribed claim earns at least as much as switching. Against a person who habitually takes the ones, the numbers change.

## One point can reverse the decision

Try **5, 7, 8** against **37**, again with ones and fours. Ones give 5 × 7 + 1 + 1. Fours give the shorter 8 × 4 + 5. Both hit the target. Should a leader still reach for the shorter answer?

| Entering the last round | Ones · win / tie / loss | Fours · win / tie / loss | Best claim against this rival |
| --- | ---: | ---: | --- |
| Tied | 179 / 280 / 270 | 353 / 76 / 300 | Fours |
| One point ahead | 182 / 358 / 189 | 260 / 88 / 381 | Ones |
| One point behind | 188 / 286 / 255 | 368 / 109 / 252 | Fours |

These are round outcomes against a separately verified equilibrium for each score. A leader can win the match by tying the round. Claiming ones reduces losses from 381 to 189. A trailer needs a round win to salvage a drawn match. In the final row, fours give 368 chances to do that. The policies used to check the rows are listed in the script. The result assumes a standalone duel with half credit for a drawn match. An elimination rule that advances the higher seed gives that draw a different value.

## What introduces the contest

The [original game](PUZZLES.md) gave each player five independent digits. Best arithmetic drew **79.61%** of three-round matches. Awarding equal distances to the shorter expression would lower this to **32.99%**, while leaving the other player unable to affect your hand.

For a common target, the revised table draws two distinct bonus digits independently of the hands. Each of the 36 unordered offers is equally likely. Each player privately draws three digits from 1 to 9 with replacement. The choice now affects both hands. On a split you get two copies of the digit you chose. If both claim the same pair, each must use exactly the original three tiles. Either way you calculate a single total from left to right. Bank after three or more digits, or finish by using all the tiles.

A public reveal tells you which pair your rival claimed. Only your own digits, running total and unfinished operation appear in your view. Both totals and lengths are shown after both players finish. Move counts and timing can indicate when the first player stopped. Under best arithmetic, there is no advantage to seeing that length. You already want the closest available answer and then the shortest. Human execution under a clock may differ. A pre-change save continues to deal five digits and judge distance alone.

### Comparing lighter rules

All four experiments start with the same public target and two offers. The players use optimal arithmetic. Each row reports the tie rate when both use the approximate claim policy for a tied final round, followed by the extra points above 50% available to a player who knows the rival's policy and best responds. A random picker flips a fair coin. A greedy picker chooses whichever bonus would give their own best finish on a split, flipping on ties.

| Starting digits + bonus | Tied rounds | Edge against random | Edge against greedy |
| --- | ---: | ---: | ---: |
| Four + one | 49.52% | 4.33 pp | 1.50 pp |
| Three + one | 32.12% | 6.51 pp | 1.48 pp |
| Three + pair, distance alone | 55.93% | 2.91 pp | 1.36 pp |
| Three + pair, shorter breaks ties | 36.94% | 7.50 pp | 2.12 pp |

The last rule preserves the five-tile challenge and gives the largest reward here for reading predictable claims. The three-plus-one rule gives the fewest ties. Either still gives the deal considerable influence. These comparisons measure policies, and we have no human enjoyment scores.

### Three-round study

For each of **1,332** target and offer combinations, compute the rank for a blocked hand and both possible bonuses. That rank is three times the error plus the number of digits beyond three. Weight each sorted starting hand by its one, three or six orderings. For a given rival policy, four histograms of rival ranks let us price either claim for every hand. The [tests](../tests/golden.test.js) also compare those prices with direct pairwise counts.

Expert uses 128 updates of regret matching, predicting the next step with one extra copy of the most recent regret and averaging played probabilities with squared step weights. At a level score it values winning and losing the round equally. With a one-point lead in the final round it avoids losses. With two rounds left it uses the estimated last-round loss rate for a leader, 0.31764. This lies between 0.31752 and 0.31776 from the two policies' best responses, averaged across visible deals. A win now would clinch the match and a loss would bring it to level terms. Relative to a tie now, gains and losses are therefore in the ratio 0.31764 to 0.68236. A trailer faces the reverse stakes.

| Rival, with best arithmetic | Expert match points | Best response to that rival |
| --- | ---: | ---: |
| Expert | 50.00% | 50.017% |
| Greedy picker | 51.83% | 53.67% |
| Random picker | 60.38% | 62.22% |

The best response knows the rival's policy and sees its own hand. It never sees the rival's actual hand or pending claim. Work back from the match result through all score margins, maximizing over both claims on each private hand and public offer. The script checks that increasing the lead never lowers the continuation value, so using the best arithmetic is sufficient. This measures the opportunity to exploit the implemented policy under independent deals and fresh random choices. Numerical results use floating point. Only the worked final-round deals above carry integer equilibrium proofs.

Expert against Expert draws **27.15%** of matches in that model. A separate engine run with 512 fresh seeds and exchanged seats recorded 359 wins, 302 draws and 363 losses against Expert and 427 wins, 282 draws and 315 losses against House. House values bonuses greedily, then uses shorter arithmetic searches. The observed result against House includes both differences.

## Reproduce

```sh
node scripts/golden.js --alternatives=1
node --test tests/golden.test.js tests/continuity.test.js
node tests/bot-sparring.js --games=formula --opponents=house,expert --trials=512 --seed=104863
node tests/bot-lessons.js --games=formula --trials=64 --seed=104863
```

The first command also cross-checks all 49,062 reachable sorted hand and target combinations against a positional expression search. Remove the alternatives flag to skip the comparison of lighter rules. The remaining commands use synthetic games, including sealed claims in both orders, reconnects, score changes, old saves, private reviews and the two examples above.
