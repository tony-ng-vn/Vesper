# High Ground · the extra turn that changes a line

**Cover C1.** You are white. White owns the first two stacks at height three. Black has a single stone at C1 and another at E5. All other squares are empty.

| | A | B | C | D | E |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | ○3 | ○3 | ●1 | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | ●1 |

Your second layer at C1 is protected for one reply. The other two white stacks are locked for good. Black can play D1, but you can cover that first layer immediately. If black plays elsewhere, D1 is empty. Either way you win on the next move.

To set it up, play A1, A1, B1, B1, A1, C1, B1, E5. Only C1 forces the next win. The test takes every one of the 21 legal replies through the dealer and checks D1 after each. On the earlier board, black could simply retake C1.

Now try the defender's problem. Play A1, A1, B1, B1, A1, E5, B1, D5, C1. Black to play. White threatens D1. The only defence is covering C1. See what happens if you try filling D1.

## How bad was the original advantage?

**Every one of the 25 openings wins in at most 13 individual moves**, against any defence under the old rule.

1. Place a stone anywhere. Whenever your rival covers one of yours, immediately reclaim it. It is now locked. This costs a turn apiece without changing the number of visible stones either side owns.
2. After the rival first takes a fresh square, either your original row or your original column is still free of enemy stones. Choose any four consecutive squares on that line containing your opener. Play a second stone in that group.
3. After their second fresh square, at least one of the two missing slots in your group is open. Use it. You now own three of your four targets.
4. Keep reclaiming any covered stone. Otherwise take the last slot, covering a single enemy if necessary. The rival has at most two visible stones before moving, so they cannot reach four in one move. They have no permanent blockers since you only cover an enemy base to win.

You take four target squares plus at most three recaptures. [The check](../scripts/stack-opening.js) fixes one continuation per opening, then tries **every** legal response to that continuation. It counts full move sequences. A separate pass replays them all through the dealer on the earlier rules.

| Last move | Winning sequences for first seat |
| --- | ---: |
| 7 | 264,000 |
| 9 | 1,584,000 |
| 11 | 3,960,000 |
| 13 | 3,960,000 |
| Total | 9,768,000 |

Reducing the height limit to two would reverse the problem. The second player could always cover the first player's latest stone, immediately locking it. The opener would have to keep placing single stones on new squares. Eventually the other player would own a whole line.

## Protecting a single layer

New games give a fresh second layer protection for just the next reply. The square is marked and named. A first layer remains vulnerable. A third layer is permanent. An existing save without the protection marker keeps its old legality, rules and review. Scores show the longest run so far. Only the visible line can win.

The comparison uses 100 games per entry at seed 258373. Both players use the same search, changing the depth and the protection rule. The first three columns give opening-seat wins when both pick their moves freely. For the last column we cycle the initial move through all 25 squares four times. There were no draws.

| Protection for one reply | Depth 4 | Depth 5 | Depth 6 | Depth 6, all openings |
| --- | ---: | ---: | ---: | ---: |
| None | 77 | 72 | 100 | 100 |
| Every placement | 54 | 89 | 93 | 80 |
| Only the second layer | 84 | 71 | 40 | 53 |

The chosen rule breaks the immediate recapture and preserves the danger of blocking a line with a single stone. At the deepest search tested it also gave the closest split of these three rules. **The measured advantage changes sides with search depth.** There is no proof of a fair starting position under perfect play.

On a separate set of live games at seed 623839, Expert against Expert gave the first seat **177 of 400** free-opening wins and **220 of 400** with all openings equally represented. Free-opening games averaged 22.3 individual moves and produced 341 distinct move sequences. Expert against House won all 400 as opener and 289 as responder, or 86.13% overall. Both seats still face the same empty board each game. Swapping roles on a rematch remains sensible.

## What the resident can see

Both players see every top and height. Since only a rival may cover, each stack's lower colours follow from those two facts. The bot and the review both consider all 28 four-square windows. When the enemy has three visible stones and the fourth square is available to them next turn, your defence must cover one of those three or win immediately. Against multiple threats, a defensive cover has to lie in their intersection. Discard the locked squares and the currently protected top.

Both House and Expert check every candidate for an immediate win or a forced win on their next turn. At quiet positions they examine up to eight moves at the root and four deeper in the tree. This includes every forced defence, since those fit in one window. House searches three moves ahead. Expert searches six and extends up to two further forced replies. A cache shares public opening evaluations while leaving ties to fresh draws. The search can still miss a quiet strategy outside the selected moves.

## Reproduce

```sh
node scripts/stack-opening.js
node scripts/stack-opening.js --dealer
node scripts/height-study.js
node scripts/height-study.js --holdout
node --test tests/high-ground.test.js
```

The dealer pass is the long one. It traverses each branch in place, checks each accepted move and restores the previous state for the next reply. The unit tests include the faster enumeration, saved games, the two positions above and direct checks of the tactical advice.
