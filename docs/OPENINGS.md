# Two tempting opening changes

**Bagh-Chal.** Ask Expert to play the goats. The first goat now goes to a randomly chosen edge midpoint. C1, A3, E3 and C5 all leave the corner tigers without an immediate jump. The centre also survives one move. Looking a few turns ahead had been enough to favour the centre in every one of 128 sampled original openings, yet that choice performed poorly over whole games.

**Nine Men’s Morris.** Outer and inner corners produced big gains against the resident. Every family had a reply that defeated it in all 32 continuations tested. I kept the existing opening policy. Try A1 followed by D1 or C3 followed by A1. After those two placements let Expert play out the position, then see if you can improve on the third placement yourself.

## Test the reply

Rotation and reflection reduce the boards to five and six opening families. I first ran Expert against Expert for each family. Then I fixed each legal answer in turn. For tigers an answer includes both source and destination. The same symmetry acts on the opening and the reply. Each row reports the opening side’s score, counting a draw as half a point.

| Board and first placement | Resident chooses the reply, 64 games | Lowest score over fixed replies, 32 games each |
| --- | ---: | ---: |
| Goats B1 | 66.41% | 54.69% |
| Goats C1 | 85.16% | 68.75% |
| Goats B2 | 69.53% | 6.25% |
| Goats C2 | 61.72% | 46.88% |
| Goats C3 | 5.47% | 3.13% |
| Morris A1 | 77.34% | 0% |
| Morris D1 | 17.19% | 0% |
| Morris B2 | 56.25% | 0% |
| Morris D2 | 28.13% | 0% |
| Morris C3 | 78.13% | 0% |
| Morris D3 | 19.53% | 0% |

There were 12 tiger replies per opening and 23 second placements per Morris opening. The weakest C1 result followed E5 to E4 and gave 19 wins, 6 draws and 7 losses. This is a minimum across noisy samples. Later moves still come from the resident policies. Nothing here rules out a better reply or establishes a value for either traditional game.

## A fresh seed

The following are wins / draws / losses for Expert in the opening role against three different rivals. The midpoint row uses the actual new random choice. The centre and both Morris corner rows use forced openings. The comparison keeps the rules, continuation strengths and separate player streams fixed within a column.

| First placement | Expert | House | Relaxed |
| --- | ---: | ---: | ---: |
| Goats centre | 0/13/115 | 2/54/72 | 95/17/16 |
| Goats edge midpoint | 83/26/19 | 105/16/7 | 124/2/2 |
| Morris resident | 34/2/92 | 45/3/80 | 127/0/1 |
| Morris outer corner | 105/0/23 | 89/0/39 | 128/0/0 |
| Morris inner corner | 112/1/15 | 96/0/32 | 127/0/1 |

The Bagh-Chal change strengthens one role against these particular opponents. If judging individual strength, switch roles for a second game. Both boards keep their original moves, captures and house draw limits.

Run the three studies independently. The script uses an isolated stream for the first move. To check the earlier policy, copy the same script into a local archive of revision `7fe15bf` and examine the empty-prefix results.

```sh
node scripts/board-openings.js --mode=screen
node scripts/board-openings.js --mode=challenge
node scripts/board-openings.js --mode=holdout
node --test tests/board-openings.test.js
```
