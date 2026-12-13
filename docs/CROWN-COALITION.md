# What can two players do that neither can do alone?

## Crown & Ash, 13 December 2026

A player tied for last can move up to second with a single point. Start by playing four instead of six on the opening crown. Another player has to change too. Neither earns an extra piece by making their change alone.

This is a constructed strategy test. It uses four ordinary seats, seven simultaneous bids and the public reveals. The people at this opening table follow specified plans. Live residents have no special agreement, signal or shared plan.

## A table where no player can improve alone

Each player uses the cards one to seven once each. A schedule assigns a card to each prize. Negative prizes are ash, won by the lowest card. Positive prizes are crowns, won by the highest. Every prize pays its absolute value. A tie for the winning card burns the prize. The three-point crown always comes first. The other six can arrive in any order.

| Player | −4 | −2 | +1 | +2 | +3 | +4 | +5 | Points | Pieces |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A | 2 | 1 | 3 | 4 | 6 | 7 | 5 | 0 | 1 |
| B | 1 | 2 | 6 | 3 | 7 | 4 | 5 | 4 | 4 |
| C | 1 | 2 | 5 | 6 | 3 | 4 | 7 | 5 | 6 |
| D | 2 | 1 | 5 | 6 | 4 | 7 | 3 | 0 | 1 |

For example, B gets the three-point crown with seven and the one-point crown with six. C wins the five-point crown. The other four prizes burn on ties. Each player earns two pieces per opponent beaten and one per opponent tied.

The [earlier search](CROWN-POPULATION.md#what-a-single-reveal-is-worth) kept C and D on 1256347 and 2156473. Among the 12,703,320 unordered pairs of A and B schedules, 16,476 were mutual best replies. For each such pair the new search also lets C or D change to any legal schedule. **6,912 pairs resist a unilateral change by any of the four players.** This is a count for the two specified starting schedules of C and D. The table above is the first result in the enumeration.

Check each player separately against the other three. Of the 5,040 alternatives including the player's own plan, 960 match A's one piece, 984 match B's four, 240 match C's six and 360 match D's one. None improves the award. Any adaptive deviation would still end in one of these allocations, because the other three follow fixed schedules. That proves a four-player Nash equilibrium for opening pieces. A championship title is a different objective.

## A public signal

Try these two changes independently.

* **A plays 1263457.** Bid four for the first crown and save the six for the one-point crown.
* **B opens with six.** Only after the first reveal, check A's card. If it was four, continue with 2134675. Otherwise use 2137645. Both schedules use the six already played.

| Change | First bids A, B, C, D | Final points A, B, C, D | Opening pieces A, B, C, D |
| --- | --- | --- | --- |
| Neither | 6, 7, 3, 4 | 0, 4, 5, 0 | 1, 4, 6, 1 |
| A only | 4, 7, 3, 4 | 0, 3, 0, 6 | 1, 4, 1, 6 |
| B only | 6, 6, 3, 4 | 0, 2, 9, 0 | 1, 4, 6, 1 |
| Both | 4, 6, 3, 4 | 1, 3, 0, 0 | **4, 6**, 1, 1 |

When both adopt, B wins the opening, A takes the one-point crown and every other prize burns. A gets four pieces for beating C and D. Against these responses A cannot earn more than four, even by changing the first signal. B gets the maximum six.

**Why read the card?** Of B’s 5,040 fixed schedules, 42 give A and B four and six pieces when A switches. Those same schedules leave B with only one or two if A stays. Another 24 give B four when A stays and six when A switches. Every one of those leaves A on two after the switch. Adapting to the public reveal achieves all three targets together.

## Can the fourth player stop it?

Only the opening bids are needed. D keeps the original plan except when A shows four and B shows six. In that case D switches the five and seven assigned to the one- and four-point crowns. Both cards are still unplayed. The new schedule is **2176453**, so this answer works in every prize order.

| D’s choice | One-point crown | Four-point crown | Points A, B, C, D | Pieces A, B, C, D |
| --- | --- | --- | --- | --- |
| Save seven | A wins with six | B and D tie | 1, 3, 0, 0 | 4, 6, 1, 1 |
| Spend seven | D wins with seven | B wins with seven | 0, 7, 0, 1 | 1, 6, 1, 4 |

**D can wait for the reveal. C cannot afford to wait.** Each has 720 ways to use the last six cards. D can still earn four pieces in 144 of them. C, having already played a three, can earn at most two, also in 144 ways. To reach four, C would have to change the opening card. These are separate replies to the same pair, with the other bystander staying put.

### Play the last two cards

In **The Twelve → Try a season decision → Crown**, you take D’s seat against the joint plan. Iris is A, Sol is B and Mara is C. The prizes in order are +3, −4, −2, +5, +2, +1 and +4. After five reveals, B has three points and everyone else has zero. All four hands can be reconstructed from public information.

| Player | Cards left | One point now | Four points next |
| --- | --- | --- | --- |
| A | 5 and 6 | 6 | 5 |
| B | 3 and 7 | 3 | 7 |
| C | 4 and 5 | 5 | 4 |
| D | 5 and 7 | Your choice | The other card |

Why expect the leader to play three? Keeping seven guarantees B first place. No rival can catch three points with only the small crown, and B can win or burn the last one. Against that decision, your seven takes second regardless of which way A and C play their remaining cards.

If B plays seven instead, the advice reverses. Keeping the other two players on the lines above, your five lets B take one point and you take four. You split first place for five pieces each. Your seven would burn both prizes and leave you with just two pieces. You have to choose before seeing B’s card.

Those last two crowns have four pure Nash equilibria among the sixteen possible endings. In all four, B plays three and D plays seven. If B plays seven, D wants to save the other seven for the big crown. That forces B to split first place, so B would prefer to play three. If B plays three, D wants to spend seven immediately. Once those two do that, neither A nor C can change their award by swapping cards.

## What happened over a full season?

For each synthetic draw, choose one of the three opening tables at random and assign the four roles randomly across its seats. Play each draw four times with the same names and starting seats. Each fixture has a separate deal and each player at that fixture has a separate random stream. The other tables play normally. After the opening all twelve players use their ordinary resident policies. Proposals, later pairings and results can all change.

The primary comparison followed 1,200 matched groups in edition II. Each cell counts seasons out of 1,200.

| Opening | A skips play-in | B skips play-in | A in semifinal | B in semifinal | A champion | B champion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Neither | 290 | 362 | 268 | 408 | 68 | 79 |
| A only | 284 | 371 | 276 | 437 | 74 | 106 |
| B only | 290 | 362 | 268 | 408 | 68 | 79 |
| Both | 404 | 713 | 432 | 630 | 110 | 144 |

The two primary outcomes are the title rates of A and B with both changes compared with neither. Intervals use 2.242 paired standard errors by group to give approximately 95% joint coverage for those two comparisons. The other intervals are descriptive.

| Role | Titles before | Titles together | Change in percentage points, paired interval |
| --- | ---: | ---: | ---: |
| A | 68 (5.67%) | 110 (9.17%) | +3.50 [1.25, 5.75] |
| B | 79 (6.58%) | 144 (12.00%) | +5.42 [2.90, 7.93] |
| C | 179 (14.92%) | 60 (5.00%) | −9.92 [−12.47, −7.36] |
| D | 64 (5.33%) | 66 (5.50%) | +0.17 [−1.85, 2.18] |

A skipped the play-in in 116 draws where the original opening had sent A into it, and lost that privilege in two. B gained 356 byes and lost five. The same opening helped both players over the season on average, but it did not protect either title in a particular draw. A won 94 new titles and gave up 52. B won 125 new titles and gave up 60.

Those 1,200 groups contain 4,800 complete seasons and 160,641 tables. The defensive reply above is a separate demonstration. C and D followed their original schedules in all four season comparisons.

### Edition I follow-up

The same four openings were tested on 600 more draws in edition I, for 80,423 tables across 2,400 seasons. A skipped the play-in 119 times before and 217 times with both changes. B’s counts were 211 and 347. The title intervals in this follow-up are descriptive.

| Role | Titles before | Titles together | Change in percentage points, paired interval |
| --- | ---: | ---: | ---: |
| A | 21 (3.50%) | 60 (10.00%) | +6.50 [3.45, 9.55] |
| B | 68 (11.33%) | 100 (16.67%) | +5.33 [1.23, 9.44] |
| C | 97 (16.17%) | 27 (4.50%) | −11.67 [−15.40, −7.93] |
| D | 30 (5.00%) | 22 (3.67%) | −1.33 [−3.75, 1.09] |

With only B changing, all four players earned the same pieces and kept the same outright win credits as in the original opening. All four players reached the same stages and had the same title outcome in both versions of every draw. Moving only A transfers five pieces from C to D. That can change later opponents even though neither A nor B gets an extra piece.

These are conditional experiments with two specified bystanders. They do not estimate how often strangers would find the plan or how real opponents would react.

## What if D reads the opening?

In draw 4420612 of edition II, Mara sat in D’s seat. The earlier prizes came in a different order from the practice table. With two crowns left, the scores and remaining hands were identical. Mercer led with three points. Mara had a five and a seven.

* **Play five.** Sable takes the one-point crown. Mara ties for third and earns one piece.
* **Play seven.** Mara takes the point and earns four pieces for second place.

Either way, Mara beat Perrin 24–17 and Mercer 21–15 and skipped the play-in. The extra three pieces moved her from fourth to first on day three. Her next opponent changed from Silas to Rook.

With five, Mara lost the playoff 0–1 to Edda. With seven, she qualified directly for the semifinal, beat Iona and won the final against Juno. This draw was selected after comparing the seasons.

The [full comparison](checks/crown-answer.json) reuses the same 1,200 edition II draws. A and B always use the joint plan. In the second run D answers their public four and six by assigning seven to the one-point crown and five to the four-point crown, whatever order the prizes come in. The 80,345 tables include a replay of all 1,200 original joint-plan seasons.

| D’s result | Original plan | Answer | Gained | Lost |
| --- | ---: | ---: | ---: | ---: |
| Skips play-in | 273 | 394 | 121 | 0 |
| Reaches semifinal | 293 | 454 | 257 | 96 |
| Reaches final | 148 | 234 | 174 | 88 |
| Wins title | 66 | 128 | 112 | 50 |

The title rate rose from 5.50% to 10.67%, a gain of 5.17 percentage points. A descriptive interval using 1.96 paired standard errors runs from 3.11 to 7.23 points. The gain depends on the other players’ choices. In practice, try Sol’s seven to see when the opposite choice pays.

Use the revision below for the comparison and the single draw. The single draw also prints the names, opening cards and scores in A, B, C, D order. D’s later matches show D’s score first.

```sh
node scripts/crown-coalition.js --edition=2 --seed=4420001 --count=1200 --reply=1
node scripts/crown-coalition.js --edition=2 --seed=4420612 --count=1 --reply=1
```

## Reproduction

The schedule check replays the four opening combinations and D’s answer through the dealer in each of the 720 legal prize orders, a total of 3,600 games. The separate practice check in `tests/crown-choice.test.js` covers all sixteen ways the four players could use their final two cards.

The season comparisons used Node 24.22.3 at `1072cd5f83d954dbe3297529fa0af3d2b34f1ab5`. Add the [population study](CROWN-POPULATION.md) and the offline scripts and tests below to that revision. Later changes to the resident policies can affect the season results. The [schedule counts](checks/crown-schedules.json) and [season comparisons](checks/crown-coalition.json) preserve the two experiments separately.

```sh
node scripts/crown-schedules.js
node --test tests/crown-signals.test.js
node scripts/crown-coalition.js --edition=2 --seed=4420001 --count=1200
node scripts/crown-coalition.js --edition=1 --seed=4410001 --count=600
```
