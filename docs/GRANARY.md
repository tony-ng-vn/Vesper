# The Granary · Why take one when two are available?

**Each round gives everyone one harvest.** Empty a pit and sow clockwise around the outside, one seed per pit. Take all the seeds from the last pit you reach. The lower running total opens the next round. On equal scores, switch starters. Highest total wins after six rounds or when the pits are empty. Equal final totals draw.

The second player in a round can take the next pick by ending behind or level. The screen says **You go again** when this happens. The ledger explains the change of starter. Three consecutive moves are impossible because the opener must hand the second pick to the other player.

## A reply that wins the game

You have the second pick in round four. You trail **9–10**. The four central squares are outside the circuit.

| | A | B | C | D |
| --- | ---: | ---: | ---: | ---: |
| 1 | 0 | 0 | 0 | 0 |
| 2 | 0 | · | · | 3 |
| 3 | 3 | · | · | 0 |
| 4 | 5 | 0 | 1 | 6 |

D2 is the only pit that pays two immediately. You lead 11–10. Your rival opens the next round and moves the single seed at D3 into D4, taking eight. With best replies you lose 14–19.

**Choose D4.** Its six seeds land in C4, B4, A4, A3, A2 and A1. You take one and tie at 10–10. The starter switches to you. B4 now has one seed. It lands in A4 and pays seven. With best replies you win 18–15. The other three one-point harvests all lose. Passing up points only works here because the next pit matters.

The test starts with 4, 3, 4, 3, 1, 3, 4, 4, 2, 4, 2, 3 clockwise from A1. Play D2, A1, C4, C1, D1, B1, C1 to reach the diagram. The test tries every legal continuation through the dealer. The ordinary review explains only the current harvest and the best next harvest, including whose turn it is.

## Why change the order?

On the original alternating board, best play gives the first seat a win in **16,730,114 of 16,777,216** ordered deals, or **99.71925%**. Another 46,874 deals draw. Only 228 give the second player a win. A counterexample to an absolute first-seat guarantee is 1, 1, 1, 1, 1, 1, 4, 1, 1, 4, 3, 2 clockwise. Every opener loses by at least one seed on that board.

A saved game already underway keeps its original alternating turns and its previous rules panel. Existing reviews also keep that order. New records identify the first or second pick within the displayed round. The number of picks, sowing direction, scoring and early stop on empty pits have not changed.

### Comparing possible rules

The same 512 generated boards at seed 811203 were solved to the terminal score margin for each order. The entries below are a selection of the comparisons printed by the search.

| Order | First wins | Draws | Second wins |
| --- | ---: | ---: | ---: |
| Alternate for all twelve picks | 510 | 2 | 0 |
| Reverse the starter halfway through | 86 | 219 | 207 |
| Reverse the starter every two picks | 118 | 213 | 181 |
| Lower score opens, switch on ties | 93 | 324 | 95 |

The lower-score rule gave the most even result of these four. It also makes the next turn a consequence of both players’ choices. The **324 draws** are a cost. A season with a standings tiebreak can still strongly favor the protected player. Try this table for swings in initiative. Be cautious about relying on it to separate nearly perfect players.

### Every starting board

With both turn orders solved to the end, each possible twelve-pit deal receives equal weight. Each pit starts with one to four seeds. A win counts as one point and a draw counts as half.

| Order | First wins | Draws | Second wins | First-seat points |
| --- | ---: | ---: | ---: | ---: |
| Alternating | 16,730,114 | 46,874 | 228 | 99.8589% |
| Lower score opens | 2,929,114 | 10,123,675 | 3,724,427 | 47.6298% |

The [six rows of census data](checks/granary-census.csv) include both the number of rotation classes and the full count of ordered deals. Read each example clockwise from A1. The search lists the first board it found in each outcome class.

The change can reverse the winner on the very same board. On **111111411432**, every alternating opener loses. Under the new rule, only D3 and B4 win. Each takes five seeds at once and guarantees a one-seed winning margin. The reverse happens on **111111111332**. The opener could win by one before. Now even the best opener loses by one.

Under perfect play the new rule draws **60.34%** of the time. If a separate contest awarded all draws to the opener, that seat could advance on 77.80% of deals. Award them to the second seat and that seat could advance on 82.54%. The ordinary table keeps equal scores as draws. A player should know which result they need before planning their final harvest.

### Playing against real policies

The following checks used the live dealer, fresh deals and separate random streams for the two seats. At seed 405921, each of 1,024 boards was played with Expert in both seats, House in both seats and one of each in both orders. Win and loss columns below refer to the opening seat.

| Rule and levels | Wins | Draws | Losses | First-seat points |
| --- | ---: | ---: | ---: | ---: |
| Alternating Expert | 899 | 82 | 43 | 91.80% |
| New Expert | 344 | 245 | 435 | 45.56% |
| Alternating House | 866 | 100 | 58 | 89.45% |
| New House | 420 | 54 | 550 | 43.65% |

A draw counts as half a point. Expert against House averaged **57.50%** with the old order and **70.29%** with the new one. Approximate 95% intervals around those means are ±1.09 and ±1.75 percentage points using a deal with both seat assignments as one observation. A second-seat advantage remains at both levels. Human skill may produce different patterns.

Across 4,096 new games, 4,521 repeat turns came from trailing and another 2,724 from drawing level. No player moved three times in succession. In 1,329 games the pits emptied before the twelfth pick. In Expert mirrors with unequal scores after six picks, the trailing player came back to win 82 of 848 times, up from 63 of 937.

**Should you always take the smallest harvest?** We changed just one player’s first decision in the Expert mirrors to a uniformly chosen smallest harvest. Their usual policy resumed afterward. For the opener, 523 results worsened, 434 stayed the same and 67 improved. For the second seat, 605 worsened, 372 stayed the same and 47 improved. This check tests one concrete shortcut. It leaves room for better play.

## Independent checks

The C++ search asks whether a mover can secure a given integer margin. After taking g seeds toward a target of t, the same player needs t − g. On a handover, the rival must fail to make g − t + 1. The current lead determines who moves after the second pick. Search stops on an empty board or after the twelfth pick. The census reduces 4¹² starting deals to 1,398,500 rotational classes and weights every representative by its number of distinct rotations. A reflection reverses the sowing direction and is kept separate.

A second solver in JavaScript searches margins using alpha–beta bounds and exact cached positions. It plays a line of optimal moves through the live dealer for each solved board. Both searches agreed on all 32 deals at seed 817573 under each order. On those 32 new boards the five-pick Expert forecast gave up the best attainable result on 13 openings. The resident sees the public score and pits and knows when a second turn is coming. Its search remains bounded. The offline solvers are separate from the live game.

```sh
node --test tests/granary-census.test.js tests/granary-study.test.js tests/teacher.test.js tests/bot-latency.test.js
node scripts/granary-play.js --count=1024 --seed=405921 --probe=1
g++ -std=c++17 -O3 scripts/granary-proof.cpp -o /tmp/granary
/tmp/granary --orders 512 811203
node scripts/granary.js --program=/tmp/granary --count=32 --seed=817573 --limit=4000000
node scripts/granary.js --program=/tmp/granary --count=32 --seed=817573 --limit=4000000 --legacy=1
/tmp/granary --census ABABABABABAB > /tmp/granary-old.txt
/tmp/granary --census trailing > /tmp/granary-current.txt
node scripts/granary-census.js /tmp/granary-old.txt /tmp/granary-current.txt > /tmp/granary-census.csv
cmp /tmp/granary-census.csv docs/checks/granary-census.csv
```

Each census is a long offline run. The JavaScript sample reports an exhausted node budget explicitly. An unresolved deal is never counted as a draw.
