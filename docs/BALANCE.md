# Balance and replay study

The clearest fairness issue was the starting square in **Thread of Gold**. A player moving second could answer every legal first-player line. Across three paired samples the first player won only 73 of 1,536 matches. Giving both checkerboard colours equal probability raised that count to **782 of 1,536**.

Six opponent policies also changed. The strongest observed difference in play was fewer repeated boards in Bagh-Chal and Nine Men’s Morris. A separate sample of those two games fell from 3,034 repeats to 115. Some tradeoffs remain, including less sharing in The Covenant.

## Full runs

These are complete synthetic matches in the shipped JavaScript rules engine. Every match ended under its own rules. The runner then replayed its decisions on a fresh deal stream. There were no rejected policy actions, forced harness endings, unresolved records or replay mismatches. The two revised runs used the final Thread of Gold opening. The original run used the bot revision after the auction work in [BOTS.md](BOTS.md). The benchmarks in that guide use different opponent mixes and predate this study.

| Measure | [Before](checks/balance-before.json) | [Matched rerun](checks/balance-final.json) | [New seed](checks/balance-holdout.json) |
| --- | ---: | ---: | ---: |
| Seed | 594107 | 594107 | 782137 |
| Completed and replayed | 1,000 | 1,000 | 1,000 |
| Decisions | 17,720 | 17,630 | 17,452 |
| Decisions with multiple forward moves | 15,934 | 15,936 | 15,705 |
| Decisions per match, median / 95th percentile / maximum | 12 / 47 / 216 | 12 / 49 / 180 | 12 / 47 / 208 |
| Distinct first choices by game | 335 | 340 | 342 |
| Distinct action sequences | 937 | 940 | 934 |
| Repeat visits to a moving board | 150 | 8 | 9 |
| Draws at the movement limit | 3 | 1 | 2 |
| Duels won / drawn / lost by the designated player | 555 / 104 / 157 | 562 / 106 / 148 | 568 / 106 / 142 |
| First seat wins / second seat wins | 358 / 354 | 365 / 345 | 363 / 347 |
| Midpoint deficits reversed in 432 simultaneous duels | 45 | 47 | 30 |
| Solo puzzles solved | 124 / 128 | 124 / 128 | 123 / 128 |
| Cooperative pairs successful | 32 / 32 | 32 / 32 | 32 / 32 |
| Group Crown & Ash games with tied leaders | 2 / 24 | 2 / 24 | 3 / 24 |

Each run covers all 61 games. The 51 head-to-head games have eight opponent pairings, each played twice with seats swapped. Players keep their personalities and separate random streams across the swap. The game has its own stream, and commitment order has another. Each of the eight solo and two cooperative games runs 16 times. Half of those openings use an early random legal choice or a full scramble in The Great Square. The only unsuccessful puzzle runs were Knight’s Tours. Some starts cannot visit all 25 cells because each knight move changes colour.

There are four additional Crown & Ash games at every size from three to eight seats. These use House, Expert and mixed lineups. In the matched rerun, 30 of 112 duel prizes and 86 of 168 group prizes burned. No group game finished with everyone at zero. Group ties are common because players compete with identical initial ranks.

**Duration.** Decisions measure how much play is required. In the original, revised and fresh runs the local median execution times per match were 1.81, 2.16 and 1.41 ms. The respective 95th percentiles were 46.81, 57.50 and 31.04 ms. This includes validation, recording and independent replay on a shared CPU. It excludes guest thinking time, network delays, animation and intentional delays between bot turns. It cannot estimate human session length.

**Diversity.** A trace counts the game and sequence of seat/action IDs. Concurrent moves are sorted by seat within each revision so that packet order cannot create a new strategy. Different deals can share one trace. Repeats count the same counter layout and side to act during the movement phase of Bagh-Chal or Morris. A movement-limit draw is a legitimate ending. These measures cannot establish whether a person enjoyed a match.

## Strategy comparison

Each row covers 102 duels. Score is wins plus half the draws, divided by matches. The first named policy is the designated player. The aggregate intentionally gives strong policies more games. It should not be read as the win probability of a random guest.

| Policies | Before | Revised | New seed |
| --- | ---: | ---: | ---: |
| Expert vs House | 65.20% | 65.69% | 70.10% |
| House vs Relaxed | 75.49% | 75.49% | 69.61% |
| Expert vs uniform choice | 92.16% | 94.12% | 94.61% |
| Expert vs first listed move | 94.12% | 95.59% | 94.12% |
| Expert vs last listed move | 87.75% | 88.24% | 91.67% |
| Expert vs fixed tactical responses | 80.39% | 83.82% | 80.39% |
| Expert vs Expert | 48.04% | 46.08% | 52.45% |
| House vs House | 51.96% | 53.92% | 55.88% |

The tactical script tries moves such as always betraying, spending an even share of an auction budget, bidding the extreme rank for a prize, following a seal declaration or taking a high-value cell. Other grids favour central choices. Other unsupported mechanics pick uniformly. These policies can expose predictable play. They do not approximate human expertise. First, last and uniform choices exclude reset, undo, back and shuffle.

The five auction games accounted for 80 duels per batch. Every payment was checked against the two revealed bids. Both sides started with a mean of 16.2 budget units. In the matched rerun the designated players retained 9.73 units halfway through and 4.13 at the finish. Their opponents retained 7.75 and 4.18. In 36 of 160 seat histories the budget was exhausted before the final auction. The fresh run had 42 such histories. These pooled values mix coins and bell seconds. The individual reports retain the budgets by game. For progress, a reversal counts a win from behind after the lower midpoint revision of a simultaneous duel. The method avoids comparing unequal roles such as goats alive and tigers’ captures.

## Changing the Thread of Gold opening

The existing lesson describes orthogonal moves, no revisits and winning by making the last legal move. Its corner is an example. New games now choose a fair colour, then choose a square uniformly within that colour. Picking uniformly across all squares would give the two theoretically winning sides 13/25 and 12/25. The engine still stores the actual pawn and visited squares. In-progress games and prior review observations keep their original positions. The score counts steps. The player with the last legal move wins even if the step counts are equal.

To see the pairing strategy, trace a snake through the five rows. Every consecutive pair shares an edge. A start at an even index leaves two runs of even length. Pair adjacent squares in each run. After every first-player move the second player steps to its unused partner. At an odd index, the first player steps to the preceding square and then pairs the remaining runs. The one spare square has even parity and the opponent can only enter odd squares. The property test checks all 25 starts, all 1,260 opposing continuations against these replies, and a balanced grid of 312 random quantiles. Each particular opening remains solvable. Before the opening is drawn neither seat receives a permanent advantage.

| Seed | Corner, first seat wins | Revised, first seat wins |
| --- | ---: | ---: |
| 594107 | 27 / 512 | 268 / 512 |
| 782137 | 25 / 512 | 253 / 512 |
| 167131 | 21 / 512 | 261 / 512 |

The first two extended samples overlap the corresponding full runs. Seed 167131 is independent. [Opening results](checks/balance-opening.json) retain the earlier fixed-corner rerun after the bot changes and the three extended comparisons.

## Opponent adjustments

A separate held-out seed, 917639, tested 160 swapped pairs per changed policy, for 1,920 complete matches [before](checks/balance-bots-before.json) and [after](checks/balance-bots-after.json). This sample does not include Thread of Gold. Overall score rose from 64.92% to 70.23%. There were 1,434 distinct action sequences before and 1,554 after. The estimates below are for this particular mix of opponents. Each interval uses the 160 paired score changes, averaging both seats first, then taking the mean plus or minus 1.96 sample standard errors. They are descriptive, with no adjustment for multiple comparisons.

| Game | Before | Revised | Change in percentage points, approximate 95% interval |
| --- | ---: | ---: | ---: |
| Nine Men’s Morris | 78.59% | 80.31% | +1.72 [−0.67, +4.10] |
| Bagh-Chal | 68.44% | 80.31% | +11.88 [+8.06, +15.69] |
| The Covenant | 47.19% | 54.69% | +7.50 [+4.00, +11.00] |
| False Witness | 61.88% | 65.78% | +3.91 [+1.54, +6.27] |
| The Oracle | 66.87% | 71.56% | +4.69 [−0.21, +9.59] |
| Gold Standard | 66.56% | 68.75% | +2.19 [−3.47, +7.84] |

- **Morris and Bagh-Chal.** Remember at most 12 completed public movements. Prefer a comparable line that avoids returning to the same position. In Bagh-Chal also search two plies at House and three at Expert, accounting for placement reserves, captures, blocked tigers and blocked goats. The 640-game comparison saw 67 move-limit draws fall to 32. Average Bagh-Chal length rose from 70.32 to 74.30 actions. The longer games contained fewer repeated boards. The number of distinct opening choices there fell from 13 to 9.
- **The Covenant.** Expert can now open either way and protects a five-point lead on the final turn. Always betraying guarantees at least a draw against any opponent because only a unilateral betrayal changes the margin. This underlying incentive remains. Sharing fell from 65.16% to 57.60% and the combined points per match fell from 28.76 to 27.39. House retains its more forgiving policy.
- **False Witness.** Expert starts with more trust, updates it from public reveals and protects a winning truthful final claim. The final gamble now considers any deficit and earlier challenges.
- **The Oracle.** Residents vary questions among equally balanced splits. At three remaining candidates, Expert guesses immediately. This can win a turn earlier while retaining two chances in three of finishing within two turns. Distinct action sequences rose from 228 to 305.
- **Gold Standard.** Expert considers three sales ahead. Bids with the same outcome share one continuation calculation. Tied lots fell from 1,104 of 1,920 to 964. The observed win-rate difference alone is inconclusive. During [tuning](checks/balance-tuning.json) an experimental opponent model scored up to 77.34% against the scripted mix. The shipped three-sale search scored 75.39% on that sample and does not assume the opponent will repeat a past bid.

## Replaying a problem match

The [Bagh-Chal example](checks/balance-cases.json) contains only the action numbers and results from two synthetic public-board games. With seed 594107, Expert against House, case `goats-0` originally revisited 63 positions and reached the move limit after 216 actions. The revised match ended on a fifth capture after 140 actions with no repeated movement positions. The regression test replays both sequences through the current rules, saves and restores each halfway through, and checks both final scores and reasons.

## Reproduction

Use Node 24 with the shipped server code. These scripts require no database, deployment or connection to a player account.

```sh
nice -n 10 node --test --test-concurrency=1 tests/balance.test.js tests/bots*.test.js
nice -n 10 node tests/balance.js --seed=594107 --timing=1 --verify=docs/checks/balance-final.json
nice -n 10 node tests/balance.js --seed=782137 --verify=docs/checks/balance-holdout.json
nice -n 10 node tests/balance.js --games=goats,mill,pact,claim,oracle,bound --pairs=160 --seed=917639 --verify=docs/checks/balance-bots-after.json
nice -n 10 node tests/balance.js --seed=167131 --games=path --pairs=256 --output=/tmp/vesper-openings.json
nice -n 10 node tests/balance.js --seed=594107 --replay=goats-0
```

Use the pre-change source revision with the same runner to recreate historical policies. The old game results, including the intermediate opening, remain in the linked reports. The main reports contain aggregate synthetic statistics, result codes and trace fingerprints. A failed assertion emits a seed, case ID and synthetic action trace. The replay switch runs that case alone. Each simultaneous commitment was checked against every uncommitted rival view, 4,884 comparisons per full run. Each run also saved and restored every match after its first action, including any unresolved seal. The harness checks local game logic and record replay. Network delivery, human behaviour and device rendering need separate tests.
