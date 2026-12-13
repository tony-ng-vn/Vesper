# What happens when two guests discover the same plan?

## Crown & Ash, 13 December 2026

A fixed allocation of ranks [earned 3.827 pieces](RIVALRY.md#can-a-challenger-discover-a-better-schedule) at a table with three current residents. It spends a seven on the four-point crown and only a three on the five. Another guest might find the same opening. Would it still pay?

Against three residents that schedule earned 3.815 pieces in a fresh comparison. When a second player used it, it earned 1.308. The [exact example below](#what-a-single-reveal-is-worth) shows a case where reading one opponent’s opening card is worth more than a whole piece.

## Six different tables

One entrant changed policy. The other three kept their strategies, names, physical seats and personal random streams for the same deal. Their choices could still respond to public play. Each number is the entrant’s mean pieces over 480 held-out deals. Every game distributes twelve pieces.

| Three opponents | Expert | Resident | Ascending | 1256347 | 2156473 | Rush | Pool | Tracking |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 Experts | 3.029 | 3.677 | 4.100 | 4.562 | 3.331 | 2.633 | 3.777 | 3.752 |
| 3 residents | 3.221 | 3.054 | 2.519 | 2.898 | 3.815 | 3.017 | 3.221 | 3.312 |
| 2 residents, Expert | 2.952 | 3.075 | 2.746 | 3.217 | 3.465 | 2.827 | 3.087 | 3.225 |
| Resident, Expert, Rush | 2.783 | 3.165 | 3.369 | 3.831 | 3.917 | 1.440 | 3.775 | 3.779 |
| Resident, Expert, Tracking | 2.744 | 3.006 | 3.050 | 3.102 | 2.869 | 2.931 | 2.604 | 2.696 |
| 2 residents, 2156473 | 2.346 | 2.642 | 3.200 | 2.967 | 1.308 | 2.644 | 2.396 | 2.392 |

- **Expert** is the ordinary single-game bot. **Resident** uses the current four-person championship policy for the name in that seat.
- **Ascending** assigns ranks in increasing order to −4, −2, +1, +2, +3, +4, +5. The two trained schedules use 1256347 and 2156473 in that same prize order. **Rush** spends the strongest available card for the current prize.
- **Pool** and **Tracking** make the same calculation from different forecasts. Both are offline challengers. Their inputs come from complete synthetic tables, each player's own cards, the public prize order, scores and exposed ranks.

Against three residents, 2156473 earned 3.815 pieces and won outright 178 times. Replacing one resident with another copy of 2156473 changed that to 1.308 pieces and 0 wins. The two identical plans tie every bid. They can burn a prize or lose it to someone else, but neither copy can win it. All players scored zero in 20 of these 480 tables.

## Does an exposed rank help?

At a constructed table all three rivals bid two on the opening crown and six on the next ash. Each prize burns. Reverse those bids, and the same two prizes burn. Everyone has the same hand and score as before. Against these two histories a test challenger bids six and five respectively on the next crown with the same random sample. Its control bids six in both cases. This example uses six public practice schedules so it can be reproduced in a small test.

For the main experiment, the challengers observed 1,200 practice tables. Between zero and four current residents played alongside ordinary Experts, with the number cycling across successive deals. Store all four completed allocations from each table, including duplicates. The collection had 916 distinct schedules. The challengers use the same collection throughout the comparison.

**Pool** samples an allocation uniformly from all practice examples. **Tracking** gives an allocation six times as much weight for each already revealed rank matching the opponent at the same prize. Both repair the selected schedule to respect every spent rank. Each keeps feasible future assignments and replaces an impossible card with an unused one from the past. Both lists of replacements are read in prize order. Pool’s future predictions therefore depend on which ranks a rival spent, without depending on their assignment to the exposed prizes.

To check the forecasts before making any policy claims, predict one opponent's card from turns two through six. Estimate the multiclass Brier score with 64 samples per prediction. Correct the sum of squared probabilities by counting pairs of matching samples drawn at different indices. A smaller score indicates better predictions. The familiar field mixes zero to four residents with ordinary Experts and scores all four players. The other fields score just the indicated challenger at a table with two residents and one Expert.

| Predicting | Pool | Tracking | Tracking minus Pool, approximate 95% interval |
| --- | ---: | ---: | ---: |
| Familiar | 0.5536 | 0.5459 | −0.0076 [−0.0110, −0.0043] |
| 1256347 | 0.4602 | 0.4220 | −0.0382 [−0.0436, −0.0329] |
| 2156473 | 0.5430 | 0.5269 | −0.0160 [−0.0220, −0.0101] |
| Ascending | 0.3971 | 0.3819 | −0.0153 [−0.0205, −0.0100] |
| Rush | 0.5083 | 0.4960 | −0.0122 [−0.0178, −0.0066] |

Tracking reduced prediction loss in all five comparisons. It did best against the older trained schedule, where the improvement was about five times the size of the change against the familiar field.

### From forecasts to bids

Sample an allocation for each rival independently, then evaluate every allocation of the acting player’s remaining hand against those same rivals. The payoff is championship pieces plus 0.4 for sole first. Sample the next card in proportion to the sum of the plans’ exponential weights, with temperature 0.23. On the next reveal, solve again.

At the fixed opening of +3, use 384 triples of rivals once. Every permutation of the remaining prizes gives the same mixture because all assignments are priced. With six cards left use 24 samples, then 64, and play the last card automatically. Treating each rival as committed to its sampled schedule is a limitation. A live opponent can respond in turn.

| Three opponents | Changed at least one bid | Tracking minus Pool, pieces | Tracking minus Resident, pieces |
| --- | ---: | ---: | ---: |
| 3 Experts | 344 | −0.025 [−0.172, 0.122] | 0.075 [−0.147, 0.297] |
| 3 residents | 365 | 0.092 [−0.060, 0.243] | 0.258 [0.042, 0.475] |
| 2 residents, Expert | 351 | 0.138 [−0.006, 0.281] | 0.150 [−0.066, 0.366] |
| Resident, Expert, Rush | 347 | 0.004 [−0.141, 0.149] | 0.615 [0.407, 0.822] |
| Resident, Expert, Tracking | 365 | 0.092 [−0.075, 0.258] | −0.310 [−0.551, −0.070] |
| 2 residents, 2156473 | 353 | −0.004 [−0.135, 0.126] | −0.250 [−0.443, −0.057] |

The first difference in the two challengers’ bids occurred on turns two through six. The opening uses the same sample and the final card is forced. The intervals on predictions and pieces use 1.96 paired standard errors by deal. They are descriptive across many correlated comparisons.

Tracking changed at least one bid in most games. Its advantage over Pool in pieces was uncertain in every field. It gained against three residents and lost against a field containing another copy of itself, relative to the current resident policy. We kept the existing championship policy.

## Can three policies beat each other in a cycle?

The screening group contained 19 policies, including each distinct generation winner in the earlier searches. At each table two entrants faced each other alongside an ordinary Expert and a resident. Replay every deal with the two focal policies exchanged across seats. Compare the pair’s mean opening pieces.

The screen compared every pair on 96 development deals. We chose the ordered triangle with the largest minimum advantage, then tested only its three edges on 480 new deals. To allow for three comparisons, use 2.394 paired standard errors for each interval, an approximate 95% simultaneous confidence level.

| Proposed edge | Development gap | Held-out gap and interval |
| --- | ---: | ---: |
| 2154367 over 1426357 | 0.344 | 0.138 [−0.217, 0.492] |
| 1426357 over 2165473 | 0.490 | 0.648 [0.270, 1.026] |
| 2165473 over 2154367 | 0.302 | 0.190 [−0.213, 0.592] |

The held-out intervals do not establish all three edges. This search could have selected a noisy gap. It neither confirms a cycle nor rules one out in other groups.

## What a single reveal is worth

Take two players at a four-person table. Keep the other two on **1234567** and **1256347**. Count only championship pieces. Suppose each player commits to a schedule before seeing any rank, with no opportunity to adapt.

Here the following cycle is exact. Each result holds for every order of the prizes. The side ahead in the pair can still finish behind a bystander.

| First plan | Second plan | Points of the pair | Pieces of the pair |
| --- | --- | ---: | ---: |
| 1234576 | 1234756 | 4–3 | 6–3 |
| 1234756 | 1237645 | 3–2 | 4–2 |
| 1237645 | 1234576 | 5–4 | 6–4 |

With these two bystanders, every pair of fixed plans leaves at least one player a profitable unilateral change. The [enumeration](checks/crown-schedules.json) checks all 12,703,320 unordered pairs of the 5,040 schedules, including duplicates. The mixed strategy below is a symmetric Nash equilibrium for these two players under advance commitment.

| Schedule | 4132675 | 3147562 | 4165732 | 3164572 | 3157462 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chances out of 89 | 42 | 6 | 28 | 7 | 6 |

Complementary pivoting found this candidate. The check needs only integer arithmetic. Against that distribution, multiply the pieces from each possible opponent by its weight and add. No legal schedule earns more than 338 in this calculation. Exactly 84 schedules, including the five above, earn 338. So each player's expected award is **338/89, about 3.80 pieces**.

### Try the first move

Let your rival keep that mixture. You get to use the public reveals. Play **four** on the opening three-point crown. After that first round, follow the schedule for the card the rival just showed. Every schedule below has a four in its fifth position, so the move you already made is legal in every branch.

| Rival revealed | Your complete schedule | Your pieces |
| --- | --- | --- |
| 4 | 1263475 | 6 |
| 5 | 2167435 | 6 against 3147562, 4 against 3164572 |
| 6 | 1237456 | 4 |
| 7 | 2163475 | 6 |

This earns **436/89, about 4.90 pieces**. A five leaves two rival schedules possible. The same reply works against both. There is no need to know the sealed plan. The dealer verifies all five cases for all 720 possible orders, a total of 3,600 games.

To see why this is optimal, imagine that after your first card you could read the rival’s entire remaining plan. For each of your seven possible opening ranks, take the best continuation separately against each of the five schedules and weight the results as before. The seven upper bounds are 380, 436, 436, 436, 436, 422 and 338, each divided by 89. The public strategy reaches the largest bound. Playing a seven immediately would give up the entire gain.

Both the cycle and this measure of information depend on the other two players. Change their commitments to 1256347 and 2156473. Now 16,476 pairs resist either focal player switching alone. In 7,260 pairs both players earn just one piece, including 120 where they use identical schedules. In 1,152 pairs they earn six and four. The enumeration fixes the other two players' plans. A [four-player check](CROWN-COALITION.md) finds 6,912 pairs where neither bystander can improve alone. Two of the four players can still improve together.

## Reproduction

Use Node 24 with the four-person resident revision on `f382262` and this offline study. The search reads only the prior search’s generation winners from `docs/checks/rivalry.json`. Training, screening and evaluation use disjoint deals. Each stream is keyed separately by deal and role. The holdout is shared across comparisons.

```sh
node scripts/crown-population.js --train=4100001 --size=1200 --develop=4200001 --screen=96 --seed=4300001 --count=480
node scripts/crown-schedules.js
node --test tests/crown-reply.test.js
```

The [counts and digest](checks/crown-population.json) cover 62,352 tables in 64.6 seconds of thread CPU on a shared Linux core, including the training and search. Only the opening was played. These measurements cannot estimate a title rate.
