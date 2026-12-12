# Ramparts · Who gets the wall?

In Mosaic Hall, take a numbered tile. The highest open neighbour sharing an edge closes. **Your rival receives its value.** In a tie check east, west, south, north. The second seat starts with one point. This is a Vesper house rule. An earlier save still discards walls without payment and starts at zero each. The in-game rules, dealer, bot and private review follow the saved version.

## Try the ending

The second seat leads 46–45 and has a choice. These are the six open squares. Columns run A to F and the first row is at the top.

| | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | · | · | · | 3 | 3 | 4 |
| 2 | · | · | · | 1 | · | · |
| 3 | · | · | · | · | · | · |
| 4 | · | · | · | · | 2 | · |
| 5 | · | · | · | · | · | · |
| 6 | · | · | · | · | · | 3 |

**Take F6.** It gives you three and leaves no wall. You finish 54–53 with best replies. The tempting four at F1 hands three back at E1. Your rival then takes F6 and wins 54–53. The other four choices also lose. The worked test replays this synthetic game and evaluates every legal continuation. In the ordinary review you see what the wall cost and a comparison over two turns.

## Why change the rule?

Previously the opener could **guarantee at least a draw on every board**. Always take a current maximum. Your rival cannot score more on the next turn because nothing increases a surviving value or restores a lost tile. Each successive pair of turns therefore preserves any lead. An unmatched final move also favours the opener.

To certify a strict win, try each maximum and branch on every equal reply. A lower reply permanently concedes the lead. This proves a first-seat win on all 64 initial boards at seed 241213 and another **253 of 256** at 504071. On the second set, the checker replayed 4,737 distinct positions across the certificates through the dealer. Three boards were inconclusive. A failed certificate leaves open the possibility of a win using lower tiles.

## Which alternative?

On those 256 boards I compared immediate margin with three-turn search under the corresponding order and scoring. Each policy breaks ties using the same seeded stream. The search knows the order, including doubled turns. Starting points are constant offsets, so these margin searches make the same choices with or without them. Each entry gives first wins / draws / second wins.

| Experiment | Immediate vs immediate | Search vs search | Search opens | Search replies |
| --- | ---: | ---: | ---: | ---: |
| Previous rule | 245/11/0 | 245/11/0 | 242/14/0 | 245/11/0 |
| Repeat A B B A | 156/55/45 | 156/59/41 | 155/59/42 | 158/54/44 |
| Rival scores walls | 130/62/64 | 157/60/39 | 232/22/2 | 43/78/135 |
| Both changes | 109/55/92 | 90/106/60 | 190/54/12 | 36/53/167 |
| Rival scores walls and starts with one point when second | 130/0/126 | 157/0/99 | 232/0/24 | 43/0/213 |

The double-turn variant with paid walls offered closer seat scores but produced 106 draws in 256 search mirrors. The chosen variation keeps alternating turns, rewards looking ahead in either seat and always settles a completed board. The 36 tiles total 106. Every point reaches one player. With the extra point, 54 is enough to win.

## Fresh check through the dealer

The native House and Expert opponents played the same 512 fresh boards for each row at seed 217109. The runner checks legal moves and the running total after every decision. Both versions together span 4,096 matches.

| First vs second | Previous | House rule |
| --- | ---: | ---: |
| Expert vs Expert | 496/16/0 | 285/0/227 |
| House vs House | 491/21/0 | 276/0/236 |
| Expert vs House | 494/18/0 | 341/0/171 |
| House vs Expert | 491/21/0 | 227/0/285 |

Expert chose below the highest visible value on 4,836 of 10,113 moves in the revised mirror, up from 430 of 10,114. Against House, with both seat assignments averaged per board and draws worth half, Expert scored **61.13%** (approximate 95% interval 58.47–63.79%) versus 50.15% previously. The interval uses 1.96 sample standard errors over the 512 paired boards. First still won 55.66% of the new Expert mirrors. These policy comparisons leave optimal seat value and human enjoyment open.

Run the following locally with Node 24.

```sh
node scripts/ramparts.js --count=64 --seed=241213
node scripts/ramparts.js --count=256 --seed=504071
node scripts/wall-play.js --count=512 --seed=217109
node --test tests/ramparts.test.js
```
