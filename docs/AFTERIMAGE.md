# Afterimage

Two players in the Card Salon each study the same six cards. Turn them over to see three shared cards. Pick two numbered backs to complete your hand. Press a selected card to return it or a third card to replace the first. Only **Seal** sends the pair. Over five rounds, each win earns one point and tied hands earn nothing.

**High wins unless you picked a common position.** Then the weaker hand wins. In the lesson, positions 1 and 2 hold Q♠ and 3♣. Your rival takes 1 and 4, Q♠ and Q♦. The shared Q♥ gives you a pair and your rival three queens. Position 1 is in both picks, so your pair takes the point. If your rival had picked two different positions from yours, the stronger hand would have won.

## Why change the scoring?

Originally the same strongest hand was open to both players every round. Perfect recall could always force at least a tie by selecting it. That remains the rule when resuming an old save, even with one player already sealed. A new deal at that same saved table keeps its original rule. New matches carry `overlapLow` in the game, seat projection, observation and resolved ruling.

Each position in a single pack holds a unique card, so the [dealer](../server/duels.js) can identify overlap from the two public pairs. A matching rank in another suit is a different card. The public ruling carries the two played pairs and the flop. Unused positions stay out of it. The [private review](../public/coach-table.js) uses that seat’s original six cards and compares the recorded pair to all 15 possible replies. It can show one change that would have reversed the round against the same cards. The counts describe possible choices, without assuming a uniform opponent.

## What each guest can see

At a new table the server sends the six faces to each guest separately. **Turn over** requests the shared cards. This takes one server round trip. The dealer persists that seat’s phase without extending the clock or advancing the round. A reload after turning restores the same three shared cards and keeps the six positions covered. A late turn after the deadline cannot expose an unseen flop.

Only a sealed pair counts as a decision. An unresolved turn or seal sends no table update to the rival. The review can still show the six original faces because the dealer keeps a separate observation. Players can of course write down or photograph cards they have seen.

A match saved before this change keeps its original local turnover. At a new table, an older browser may require one more press on **Show shared cards**. A current browser reconstructs the 15 fixed labels from a short code only on an exact match. Older readers, reconnects and changed menus all receive the full list.

## How the residents play

* Relaxed can improvise or forget one of the six positions and choose for a high hand.
* House mixes high hands with counters to a rival who always chooses the strongest hand. A resident’s appetite for risk changes the balance.
* Expert compares all 225 combinations using the [same payoff](../public/scoring.js) as the dealer. A [matrix solver](../public/gold.js) chooses a distribution that protects against the best reply. If the other player always picked a highest or lowest hand in at least two public reveals, Expert sometimes counters that habit. The adjustment applies 12% of the time after two observations and 20% after three or four. A rival can switch. The guarantee for the underlying distribution does not extend to that adjustment.

A tied deal can clinch victory for a player one ahead on the last turn. For a player one behind, only winning the deal saves a draw. Expert prices these cases exactly. With several deals left, [the policy](../server/bots-memory.js) uses a short estimate from 4,096 independently seeded deals. For each remaining score difference, use the values after a loss, tie and win from the following stage. Scale a win to +1 and a loss to −1, solve each deal at the corresponding tie value and average the results on the original scale. The table rounds those estimates to three decimals. No future cards enter the live decision.

## Reproduction

```sh
node --test tests/afterimage.test.js tests/ruling.test.js tests/gold-solver.test.js
node --test --test-name-pattern=Afterimage tests/continuity.test.js tests/stream.test.js
node scripts/afterimage.js --prices=4096
node scripts/afterimage.js --count=1000
```

Seed 241215 gives the same 5,000 deals for each matchup. Each row runs 1,000 complete matches through the live dealer. The first policy alternates seats, including who seals first. Deal generation and each seat's decisions use separate random streams. High and Low choose the first highest or lowest poker hand. Random samples all 15 pairs uniformly. Protected uses Expert without its adjustment to repeated public choices.

| First policy | Rival | Wins | Draws | Losses | Tied deals |
| --- | --- | ---: | ---: | ---: | ---: |
| Expert, earlier rules | Expert | 0 | 1,000 | 0 | 5,000 |
| Expert | Expert | 381 | 235 | 384 | 1,259 |
| Expert | House | 530 | 157 | 313 | 755 |
| Expert | Relaxed | 559 | 98 | 343 | 374 |
| House | Relaxed | 707 | 152 | 141 | 1,285 |
| Expert | High | 686 | 55 | 259 | 251 |
| Expert | Low | 566 | 158 | 276 | 1,055 |
| Protected | High | 624 | 66 | 310 | 266 |
| Protected | Low | 419 | 195 | 386 | 1,163 |
| Expert | Random | 516 | 133 | 351 | 564 |
| House | Random | 494 | 126 | 380 | 459 |
| Relaxed | Random | 365 | 113 | 522 | 441 |

At even scores, the protected policy put weight above 10⁻⁸ on 7.78 pairs on average. The largest expected advantage of any of the 15 replies on any sampled board was below 3 × 10⁻¹⁴ points. No single pair on these boards avoided defeat against every possible reply. The [regression tests](../tests/afterimage.test.js) also check every pair against every other pair on two specific deals, including an ace worth zero in the pack’s encoding. These are synthetic results. They do not establish a draw rate for human players or exclude exceptional deals.
