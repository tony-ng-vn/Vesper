# Twins · When to miss on purpose

**You lead 2–1. Your first flip at D2 shows a new moon.** You remember a cross at B3, a triangle at C4 and a club at D4. Five pairs remain. Should you flip another unseen tile?

| | A | B | C | D |
| --- | --- | --- | --- | --- |
| 1 | ? | ? | · | · |
| 2 | · | · | · | ☽ |
| 3 | · | ✚ | ? | · |
| 4 | ? | ? | ▲ | ♣ |

Dots have already scored. Of the six question marks, **one** matches your moon. Three reveal the other half of a pair your rival can now collect. Two are the last untouched pair. Turning B3 again misses, passes the turn and forces your rival to face that same uncertainty if they want to make progress.

Against someone who remembers every public flip, takes known matches and starts each other attempt with a new tile, the continuation matters. If both players choose their second flips strategically under those conditions, taking the risk here earns **37.5%** of a match point. Deliberately missing earns **63.3%**. A win counts one and a draw counts half. Someone who forgets a position can change the calculation.

To replay with the test deal, flip C4/C2, A3/A2, D3/D4, D1/C2, B3/C1 and C1/D3, then D2. Every move is legal. The review uses only the earlier personal decisions and public reveals. An incomplete review skips the strategic comparison. Older games keep the same cards, scoring and legal flips.

## Why leave the full solution in the study?

Twins ends after 90 attempts even with tiles still down. Perfect recall makes it possible to waste a turn by turning two different known tiles. Under one optimal policy, that move becomes common enough to overwhelm the memory game.

| Both seats follow this policy | First-seat points | Mean attempts | Two-known misses per game | Incomplete at cap |
| --- | ---: | ---: | ---: | ---: |
| Optimize the result using all legal moves | 49.52% | 54.60 | 42.05 | 43.63% |
| Take known pairs, otherwise always reveal | 51.40% | 12.39 | 0 | 0 |
| Require a match or at least one new reveal, optimize everything else | 50.15% | 14.29 | 0 | 0 |
| Expert takes known pairs and starts fresh otherwise, then chooses the second flip strategically | 49.13% | 13.20 | 0 | 0 |

The percentages and lengths above come from the model. It breaks equal values in favor of a known match, then a new reveal. Other optimal tie breaks may change the duration. Against a fixed greedy opponent, unrestricted optimal play earns 66.19% moving first and 67.30% moving second. If one side must make progress and the other knows that restriction, best play gives the restricted side 41.55% first or 41.91% second. There is a real price to keeping practice moving.

**The ordinary rules still allow a deliberate miss.** Expert will withhold a second reveal only after the first has shown something new, when the calculation strictly favors withholding. Each completed attempt in a fresh Expert mirror therefore either collects a pair or uncovers a new tile. Eight pairs and sixteen positions give an upper bound of 24 attempts. The shorter clock in a late restored game can invalidate the model, so the policy falls back to its previous choice when that bound no longer fits.

## Checking the decisions

The first solver counts fully unknown pairs, known singles and known pairs. It also tracks the score difference, actor and attempts left. If there are u fully unknown pairs and s singles, there are m = 2u + s exchangeable unseen positions. A fresh draw has 2u ways to show a new symbol and s ways to close a known pair. After a new first symbol, distinguish its unique hidden mate from every other hidden mate. A miss switches whose score is valued. A match adds one and keeps the turn.

For a win, tie or loss use 1, 0 or −1. Multiply each state value by m! and compare integer totals. Each unseen flip removes one factorial factor, and 16! fits exactly. A second pass follows the decisions forward with probability weights to measure duration and check that the game value agrees.

A smaller calculation runs in practice. Known pairs can be collected immediately in this model. It needs only u, s and the lead. It agrees with the full count recurrence under the same restrictions in all 120 combinations checked, with 38 strict reasons to withhold. The tests also search actual hidden arrangements for the last two pairs and swap unobserved tiles in the worked position.

## Live dealer check

At seed 460218, 16,384 fresh Expert mirrors finished in a mean of **13.20 attempts**, at most 15. They gave 7,292 first wins, 1,560 draws and 7,532 second wins. Another 32,768 games put Expert against House in both seats on the same deals. Expert’s points rose from 78.25% to 79.63% compared with the earlier policy. No revised Expert missed a known mate on the second flip in those 49,152 games. No match reached the limit with tiles left.

The practical gain against House was modest. The larger difference is what a guest can learn from a missed pair. The lesson audit counts a justified withheld reveal separately from a stale guess.

```sh
node --test tests/twins.test.js tests/bot-mentor.test.js tests/bots.test.js
node scripts/twins.js --count=16384 --seed=460218
node tests/bot-lessons.js --games=pairs --trials=64
```

To reproduce the previous opponent, copy only `scripts/twins.js` into a clean archive of `7fe15bf`. The final three rows printed by the game simulation use whichever opponent that archive contains. The probability calculations are independent of that implementation.
