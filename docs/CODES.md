# The guess you know is wrong

**Try 1234 in Cryptogram. Suppose the reply is ●●●.** Three positions are correct. Which position should you change?

There are eight possible answers. Each is a single substitution of 5 or 6 into the original guess. Try **1245**. It changes two positions, so it cannot possibly be the answer. Its six possible replies are unusually helpful.

| Reply to 1245 | Remaining answers |
| --- | --- |
| ●○ | 1634, 6234 |
| ●○○ | 1534, 5234 |
| ●● | 1236 |
| ●●○ | 1264 |
| ●●○○ | 1254 |
| ●●● | 1235 |

Any one of the eight possible answers could leave you with three choices. This probe always leaves one or two. When the next guess is your last, use a possible answer instead.

## Can a wrong guess save a whole turn?

Yes, for two of the three games. These are the fewest attempts that guarantee a solution, counting the final submission. The second number in each strategy column is the **minimum total attempts** across all secrets among policies that guarantee that deadline.

| Game | Equally likely secrets | Any legal guess | Only guesses that still fit | Opening |
| --- | ---: | ---: | ---: | --- |
| Three Locks | 216 | 5 / 854 | 6 / 864 | 123 |
| Cryptogram | 360 | 5 / 1,446 | 6 / 1,453 | 1234 |
| Silent Order | 120 | 6 / 535 | 6 / 536 | 12345 |

**Three Locks.** After 123 gets one ● and no ○, 48 codes survive. A sensible guess is 145. It fits, and the average reply group has size 438/48. The impossible 245 leaves a slightly larger average group of 440/48. That small disadvantage disappears on the next turns. With best follow-ups, 145 costs 151 guesses across the 48 cases, and 245 costs 150, counting this guess in both totals. Either can guarantee a finish within four further attempts including this one. The largest group is 14 for 145 and 13 for 245.

**Silent Order.** Suppose 12345 earns three exact positions. The ten remaining orders are all single swaps. Try 13254, which makes two disjoint swaps. Zero matches leave four possibilities, one match leaves four, three matches leave two. Every single swap could leave six. This local advantage still leaves the overall worst case at six attempts.

Each game allows eight attempts. These make good individual lessons in useful questions. A win alone says little about efficiency once a player knows a reliable strategy. The dealer and scoring are unchanged. After play, the private review compares the largest possible reply groups. An impossible suggestion must beat every surviving guess on that measure and leave time to submit a solution.

## How the bound was checked

Run `node scripts/code-depth.js` for all three games, or append `--game=lock` for just the Three Locks experiment. The script fills 190,656 guess and secret pairs using the live move handlers. For every resulting clue it checks that the public evaluator reconstructs exactly the same group of secrets. Relabelling digits makes all distinct-digit openings equivalent. Permuting positions reduces the Three Locks openings to 111, 112 and 123.

For each deadline, count the remaining secrets once for the current guess. Partition them by reply. Each group except a perfect match needs another solution with one fewer attempt. Add the minimum costs of those groups. A guess that leaves the entire original group cannot help. A guess that cannot possibly be right may still split that group.

The search bounds the cheapest possible continuation by allowing one exact answer and up to *f* other replies per node, where *f* is the number of distinct nonwinning marks. Such a tree could finish at most 1, then 1 + *f*, then 1 + *f* + *f*² secrets, and so on. Each remaining secret at each level costs at least one more attempt. A branch that cannot improve the best known cost is skipped. The script tries deadlines in order and fails if the state budget runs out.

From a fresh game the automatic player follows one such optimal tree. It normally minimizes expected reply group size, with 20 exceptions across all three games. The exceptions are indexed by the visible guesses and marks. The script reports them and checks the actual bot one digit at a time on every secret. Use `--generate=1` to print the new prefixes without comparing to the existing policy. Arbitrary human prefixes and resumed games with incomplete history can lead outside this tree. The fallback considers the displayed clues and honours the partial guess where possible. `node --test tests/code-depth.test.js` covers these lessons and the complete fresh-game attempt distributions.
