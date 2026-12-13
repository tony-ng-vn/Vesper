# The Rolling Die · When two beats four

Both dice start at A1. Your die is light. Read both sets of top, north and east faces. **Right** brings up the opposite of east. **Down** brings up north. Opposite faces add to seven.

Choose in secret. Both directions are revealed together. Take the new top face in points, doubled on gold. A dark dot warns that the rival can reach the same square this roll. If you meet, **the lower face takes both scores**. With equal faces each player keeps their own. The eighth roll always brings you together at E5. Highest total wins.

## The seven-point ambush

The lesson starts with gold at E2 and C5. Your die shows 1 on top, 2 north and 3 east. Your rival shows 2, 1 and 4.

* If both roll right, your 4 meets their 3 at B1. **They take seven.** They can force the game from there.
* If you roll down against that same right, your 2 trails their 3. **You can now force a win.**
* If they expect the dodge and go down, your 2 meets their 1. They take three. You would have preferred to go right.

The reveals are observations. The continuation values below come from working back from E5. A win earns one match point and a draw earns half.

| Your first roll | Rival right | Rival down |
| --- | ---: | ---: |
| Right | 0 | 5/6 |
| Down | 1 | 1/6 |

Going right half the time secures half a point **in expectation** against either reply. The rival needs right two times in five to leave your choices equal. Alternating your rolls in a pattern that another person can read loses this protection. In a completed review, expand **What if we rolled differently?** to compare immediate gains and match points for your own decision.

## Why two dice?

On the archived solo course, 16 of 70 routes score 31. Try RRRDDRDD. Whoever went second could watch the first course and copy any route. A saved solo run still follows those rules. Even alternating turns with a single shared die, crediting the mover after each roll, gives a forced draw at **all 24** initial orientations.

We considered four ways to score simultaneous dice before adding gold. Each was tested on all 276 unordered pairs of distinct orientations. “Close” means the first die’s starting share falls between 45% and 55%, inclusive. A mixed opening strictly requires both sides to vary their rolls. The last two columns only consider close deals.

| Meeting rule | Level at 50% | Close | Mixed openings | Average draw rate |
| --- | ---: | ---: | ---: | ---: |
| Each scores their own | 51 | 51 | 0 | 100% |
| Cancel both scores | 53 | 57 | 2 | 89.31% |
| Higher face takes both | 20 | 31 | 6 | 29.87% |
| Lower face takes both | 53 | 69 | 38 | 25.08% |

In the last two rows equal faces split the points. Taking the lower face gives a player who expects a meeting a reason to roll low. Gold offers a reason to take that risk.

## Selecting the courses

There are 23 squares other than A1 and E5. Placing two doubles and choosing two different dice gives **69,828** unordered deals. The live planner screened all of them with an absolute tolerance of 10⁻¹⁰. A separate check using all six physical faces and exact fractions verified every retained course.

| Cumulative condition | Remaining |
| --- | ---: |
| Both sides can secure half a match point in expectation | 11,600 |
| Both need to mix on roll one, with each direction used at least 15% | 5,210 |
| Draw rate below 25% and over 1.5 such mixed choices in expectation | 147 |
| Removing either double changes the starting value or an opening frequency | 101 |

The dealer picks a retained course uniformly, then randomly assigns its dice. The set covers all 24 orientations in 57 different pairs. The only later uncertainty in the rules is the rival’s current choice. Once the two rolls are known, the new positions, orientations and scores are determined. Going first or second to seal gives no extra view of a pending choice. Practice therefore offers a difficulty selection and no order switch.

For the draw and mixture calculations, if two pure choices both secure the value, the planner chooses each half the time. Another optimal player might break those ties differently. This convention produces a **10.33%** draw rate and **2.019** substantial mixed decisions on average. The second figure counts joint steps meeting the 15% test, including the opening. A die against an edge has only one move. A decisive early lead can also make later decisions irrelevant.

## What a rival can punish

Imagine they know your opening habit. They can pick a counter before the reveal, then both of you play optimally. Results give every starting assignment equal weight.

* **Open for the largest immediate face, counting doubles**, with equal choices split evenly. The rival can force a win in 116 of 202 assignments. Your mean share is 13.76%.
* **Toss a fair coin for the first direction.** This is optimal in 98 of 202 assignments. Your mean share rises to 42.36%.
* **Mix for this particular course.** Even an informed rival can hold you only to 50%. This takes account of future interceptions and the forced last meeting.

Giving a draw to one player changes this result. In a hypothetical qualifying cut, with both sides playing for advancement, the protected player advances 55.55% of the time on average. With gold at E3 and A4, the player holding 4/1/5 advances with probability **2/3** if protected. Give that privilege to the rival holding 6/5/3 and their probability is **10/19**. The ordinary table uses shared draws.

## How far should a resident look?

Relaxed chooses uniformly 40% of the time and otherwise takes the highest face after doubles. House looks ahead four joint rolls and values an unfinished position by the score margin. Expert searches to the finish and values the result. Each sees the same public board and score as the corresponding human player.

| Forecast for House | Expert vs House | House vs Relaxed | House vs a best response |
| --- | ---: | ---: | ---: |
| Two rolls | 68.86% | 76.26% | 3.14% |
| Four rolls | 59.12% | 83.24% | 14.77% |
| Six rolls | 52.10% | 84.67% | 32.56% |

Each entry averages the first named policy’s points over both seat assignments, all deals and all random choices. The last column allows a perfect rival to know the exact policy at every future turn. Four rolls leaves a visible challenge above House while giving it a better defense than the short forecast. A determined player can learn to exploit that horizon.

The separate path check walks **872,741 decision histories and 494,900 endings**. At each decision it obtains the planner’s mix from each side’s own orientation. It then fixes one policy and lets the other best respond from that point forward, once in each direction. The maximum absolute discrepancy from the planner’s value was below 10⁻¹⁰. This result covers the listed courses and the match-point objective. Public solver code can also be run by a player outside the table.

### A fresh check through the dealer

The following synthetic trials used 1,024 paired deals per opponent, swapping the Expert’s seat. The final column gives approximate 95% intervals using both games on one deal as a single observation. The samples measure these policies, with no human participants.

| Expert against | Wins | Draws | Losses | Expert points |
| --- | ---: | ---: | ---: | ---: |
| Expert | 932 | 210 | 906 | 50.63% ± 1.75 |
| House | 1,180 | 115 | 753 | 60.42% ± 1.92 |
| Relaxed | 1,693 | 25 | 330 | 83.28% ± 1.61 |

A separate 768-game sweep checked 6,144 private locks and produced review tips for 12,288 decisions. Neither the opening study from the archive nor these repetitions measure how quickly a person learns the strategy.

## Reproduction

The deal scan checks the committed list by default. Add `--write` to rebuild it. The Python check uses the standard library and prints the lesson, the tiebreak example and aggregate results. Add `--all` for every course.

```sh
node --test tests/rolling-die.test.js tests/table-values.test.js tests/continuity.test.js
node scripts/rolling-die.js
python3 scripts/rolling-proof.py
node scripts/rolling-audit.js --depths
node tests/bot-sparring.js --games=cube --opponents=expert,house,relaxed --trials=1024 --seed=259097
node tests/bot-lessons.js --games=cube --trials=256 --seed=861923
node tests/bot-latency.js --games=cube --trials=128 --seed=693731
```
