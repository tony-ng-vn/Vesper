# Which move should you revisit?

Start with the decision where the rules changed what you stood to gain. The [frozen guide](PLAYBOOK.md) covers all 61 tables. The [game register](GAMES.md) gives current rules. An older match can retain its original rules when resumed.

## The Ticker

**Would you still choose the nine with one day left?** If your rival has a warrant, a backed two can take both prices. The nine pays nothing. The last day doubles the payout, so the rival gets 22. Two players sharing the nine receive 8 each because the dealer halves and rounds down before doubling.

Now try five against that same backed two. You earn 10, they earn 4 and they spend the warrant. Even sharing the two spends a warrant. Without one, two against nine pays 4 against 18 on the last day. Check **both** balances in the [market study](TICKER.md) before treating a cheap firm as a threat.

## Afterimage

**When does a high card beat two kings?** Memorize K♥, K♠, A♣, A♦, 2♣, 7♥ in that order. The shared cards are A♠, 9♣ and 4♦. Your two kings occupy positions 1 and 2.

| Rival’s positions | Their hand | Who scores |
| --- | --- | --- |
| 5 and 6 | Ace high | You. No common position. |
| 1 and 5 | Ace high | Rival. Sharing position 1 makes the weaker hand win. |
| 3 and 4 | Three aces | Rival. No common position. |
| 1 and 2 | The same pair | Neither. Equal hands tie. |

The [new deal](AFTERIMAGE.md) rewards remembering where a rival might reach. Your best hand can be a predictable target. These are possible replies. Your rival’s choice stays sealed until both picks are in.

## Opal Exchange

**Which of two identical purses can afford to draw?** In a new third-edition play-off, remember the first buyer. If jewel points tie, that player advances. With no purchases, the higher qualifier advances. The table result remains a draw. The first-buyer rule does not apply to ordinary play, the heats or the final.

Try the [third Amber](../tests/opal-cut.test.js). Each player has one Amber, one point and 14 coins. Three Amber are followed by three Jade and two Onyx. At the same random sample, Noor offers six if Noor bought first, seven if the guest did. The [resident’s bidding plan](OPAL.md) values a tie differently in those two positions. The first purchase can still cost more than its protection is worth.

## Gomoku and Veiled Five

**Which five squares could still form a line?** Count the gaps and the turns left. With three open squares, the player about to move gets two more stones. The other gets one. If only the second player has a line available and needs two stones, the dealer can already call a draw. Neither player can improve on that by placing stones. [The draw check](FIVE.md) gives a case with a four against a three. Runs shorter than five cannot win.

## Three tactics worth replaying

- **High Ground.** Can they take your cover back? Play A1, A1, B1, B1, A1, C1, B1, E5. Now cover C1. A1 and B1 are locked. C1 is safe for one reply. Whatever your rival does, play D1 next, covering a fresh stone if necessary. The [21 replies](HEIGHTS.md) explain why this is stronger than just filling a gap.
- **Loadstone.** What did the other player spend? At a limit of 11, playing 1 against 6 gives the rival six points now. But if both sides play optimally from there, your expected share of match points is [53.23%](LOADSTONE.md). The rival still has to spend the 1. A draw counts as half a match point.
- **The Rolling Die.** Could landing together reverse your lead? In [the opening example](ROLLING.md), rolling right against right gives your rival all seven points. Down against that same right puts you one behind, yet lets you force the win. Compare both replies before judging a roll by its immediate score.

## What changed in the replay study?

Each row uses 64 neutral Expert matches per ruleset at seed 241214. For each participant, try every alternative at their last decision with multiple forward actions. **Better** counts seats where some change improved the match outcome against the same rival commitment. **Fixed** counts seats where a bounded search proved the result independent of every remaining forward action. Both columns are out of 128 seats per ruleset. A missed guess counts as an opportunity in hindsight.

| Table | Draws before → now | Better before → now | Fixed before → now |
| --- | --- | --- | --- |
| The Ticker | 7 → 5 | 0 → 22 | 30 → 14 |
| Afterimage | 64 → 14 | 0 → 44 | 0 → 48 |
| Gomoku | 34 → 34 | 0 → 0 | 68 → 0 |
| Veiled Five | 64 → 64 | 0 → 0 | 128 → 0 |

In the earlier Afterimage, every change of outcome in this sample turned a draw into a loss. Now revisiting a shared position can reveal a way to win. In Veiled Five, taking out the guaranteed draw at the end leaves the study examining a larger board. All 128 final choices there are now unresolved under the search limit. All 64 Expert games still drew.

The neutral study does not use a resident’s qualification priorities. The Opal example has a separate test in the championship. None of these simulations measure human preference or learning.

From the repository root, compare the current output with the [baseline counts](checks/closing-study.ndjson).

~~~sh
for table in stock memory five blind
do
  node scripts/closing-study.js --game="$table"
done
~~~
