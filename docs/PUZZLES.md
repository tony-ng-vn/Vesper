# Three ways to get stuck

## Knight’s Tour · five exits and no finish

Start at C1. There are 56 ways to cover the board. Jump to B3. Five legal jumps remain and **every one loses**.

Look only at the 23 unvisited squares. A1 now has just one neighbour, C2. A5 has just C4. So A1 and A5 must be the ends of the remaining path. E1 and E5 each have two neighbours, and an interior square must use both. The result is a forced chain.

**A1 – C2 – E1 – D3 – E5 – C4 – A5**

The chain reaches both ends with 16 squares left out. From C1, jumping to A2 or E2 would have preserved 28 finishes each. The same obstruction explains all 16 legal second moves that lose a winnable start. Review distinguishes that first mistake from a later move made after every tour has already disappeared.

Each jump changes colour. A full tour uses 13 squares of A1’s colour and 12 of the other, so both ends must share A1’s colour. Of 1,728 directed tours, each corner starts 304, the centre starts 64 and the other eight possible starts each have 56. Reflections, rotations and reversals count separately. All 12 minority-colour starts lose immediately.

The independent search visits every route from the 13 possible starts and replays all 1,728 successes through the server. For each distinct pair of visited set and current square with a winning continuation, it takes one example history and counts every possible next step among all tours beginning that way. The empty board is included. At all 6,486 such positions the counts agree with the review search and the automatic player chooses a winning continuation. The search in review prunes paths with too many forced endpoints. There is no live solution prompt.

## Order of Nine · when dots hide both lines

```text
    A B C
 1  · ? 6
 2  3 · 7
 3  4 9 2
```

Find A1 first. Its column gives 15 − 3 − 4 = 8. The top row then gives B1 = 15 − 8 − 6 = 1.

There are nine possible queries and 28 unordered pairs of other covered squares for each. In 236 of the 252 masks, some line through the query already shows its other two digits. The remaining 16 allow the two-step method above. A player who recognizes a symmetry may find a shorter argument. The review test uses all 1,008 combinations of mask and live square orientation, checks the arithmetic and verifies that the hint waits for the answer.

## Golden Mean · when both players find the best total

See [the pair claim study](GOLDEN.md) for current play. These calculations use the three-round rules at `7fe15bf`. Each player draws five independent digits from 1 to 9. The target from 11 to 47 is public and common to both seats. Use at least three digits. Work left to right. With 2, 3, 4, 7 and 9 against target 20, start with 2 + 3, multiply by 4 and bank. A more elaborate exact answer earns the same point if the other player misses.

For every nonempty subset of the five positions, append each possible last digit to all totals reachable on the smaller subset. Try addition, subtraction and multiplication. Collect the totals by expression length. Equal digits still occupy different positions. Sorting leaves 1,287 distinct hands. Weight each by its number of orderings to recover all 59,049 deals. The script independently checks an Expert expression against the digits, arithmetic, best error and shortest optimal length for all 47,619 sorted hand and target combinations.

| Shortest optimal expression | All ordered hands and targets | Exact hits among them |
| --- | ---: | ---: |
| Three digits | 1,424,821 | 1,387,056 |
| Four digits | 617,695 | 595,754 |
| Five digits | 142,297 | 115,123 |
| Total | 2,184,813 | 2,097,933 |

Even the hardest target, 43, is reachable on 54,320 of the 59,049 hands. The easiest, 16, is reachable on 58,488. Given a target, count the hands attaining each best error. Square each count to pair independent hands, then add over errors and targets. The chance of a tied round is 119,161,103,563 / 129,011,022,837, or **92.365%**. Both seats have equal chances on the remaining pairs.

With draw probability *p* and equal win probabilities *q*, three rounds draw with probability *p³ + 6pq²*. Either all three tie or each seat wins once. Under best arithmetic that gives **79.607%** drawn matches. Seeing the other hand cannot improve the smallest attainable error. The deal decides which seat can attain it.

An alternative gives equal errors to the shorter expression. Grouping the same deals by error and then length gives 69,973,893,615 tied rounds, or 54.239%, and **32.993%** drawn matches. This comparison measures a hypothetical rule. It still reduces to two independent calculations. A lower draw rate alone says little about how often one player can outthink the other.

Run `node scripts/puzzle-values.js` to reproduce all three counts and `node --test tests/puzzle-values.test.js` for the worked examples and live deals. All inputs are synthetic.
