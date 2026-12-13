# Which move should you revisit?

Look for a turn where a different rival response could change your plan. The [frozen guide](PLAYBOOK.md) covers all 61 tables. The [game register](GAMES.md) gives current rules. An older match can retain its original rules when resumed.

## The Procession

**Would you trust a rival who has counted down from eight?** You played 6, 7, 8 against their 8, 7, 6. You are level at 2–2. Your 4 would beat their 5 for three points. If they skip to 3, they win those three points instead. Your 2 would catch them.

Against that surprise 3, a 4 earns about 15% of the available match points over [all 24 ways to pair the last four cards](PROCESSION.md). A 2 earns about 85%. Against the 5, the order reverses. The ordinary Expert now plays 4 about 64% of the time and 2 about 36%. Compare [both endings](../tests/procession-example.test.js) before calling the 4 a mistake.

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

The [new deal](AFTERIMAGE.md) rewards remembering where a rival might reach. Your best hand can be a predictable target. These are possible replies. Your rival’s choice stays sealed until both picks are in. At a new table, **Turn over** reveals the three shared cards on your screen. Each player turns over separately. Reloading then keeps your six cards covered.

## Opal Exchange

**Which of two identical purses can afford to draw?** In a new third-edition play-off, remember the [first buyer](OPAL-CUT.md). If jewel points tie, that player advances. With no purchases, the higher qualifier advances. The table result remains a draw. The first-buyer rule does not apply to ordinary play, the heats or the final.

Try the [third Amber](../tests/opal-cut.test.js). Each player has one Amber, one point and 14 coins. Three Amber are followed by three Jade and two Onyx. At the same random sample, Noor offers six if Noor bought first, seven if the guest did. The [resident’s bidding plan](OPAL.md) values a tie differently in those two positions. The first purchase can still cost more than its protection is worth.

**Try it at the table.** Open **Try a season decision → [Juno’s bid](TWELVE.md#bid-for-the-third-jade)**. You have four coins left and the third Jade would earn five points. Look at the first five purchases. Can you leave enough for the final two lots? Iona’s bid stays sealed until you choose.

## Gomoku and Veiled Five

**Which five squares could still form a line?** Count the gaps and the turns left. With three open squares, the player about to move gets two more stones. The other gets one. If only the second player has a line available and needs two stones, the dealer can already call a draw. Neither player can improve on that by placing stones. [The draw check](FIVE.md) gives a case with a four against a three. Runs shorter than five cannot win.

**Can you reconstruct the first three marks?** In Veiled Five, after E5 and C5, compare D2 with E2. The Expert now answers D2 by mirroring C5 at G5. Try H4 next. That one move accounted for all six first-player wins in the test of 77 possible fifth moves. Against E2 the Expert closes the opposite end of the file at E6. If you opened B5 instead, watch for D5. The [opening trials](FIVE.md) leave many draws. These are responses you can test, without any guarantee against a different continuation.

## Two choices before a capture

- **Bagh-Chal.** You have four captures. A tiger stands at A1, a goat at B1 and C1 is empty. If you picked up the tiger at E1, press **Change piece** and jump from A1 to C1. The fifth capture wins. The [review](../tests/bots-coach.test.js) judges the destination, so changing your mind leaves no false warning.
- **Nine Men’s Morris.** How many stones are left in reserve? In [one replay](../tests/bots-coach.test.js) an early removal leaves two white stones on the board, with six still to place. On turn 24, taking D6 leaves three white stones with no reserve. White flies from D7 back to D6. On turn 26, taking C4 leaves only B6 and D6. You win immediately.

## Three tactics worth replaying

- **High Ground.** Can they take your cover back? Play A1, A1, B1, B1, A1, C1, B1, E5. Now cover C1. A1 and B1 are locked. C1 is safe for one reply. Whatever your rival does, play D1 next, covering a fresh stone if necessary. The [21 replies](HEIGHTS.md) explain why this is stronger than just filling a gap.
- **Loadstone.** What did the other player spend? At a limit of 11, playing 1 against 6 gives the rival six points now. But if both sides play optimally from there, your expected share of match points is [53.23%](LOADSTONE.md). The rival still has to spend the 1. A draw counts as half a match point.
- **The Rolling Die.** Could landing together reverse your lead? In [the opening example](ROLLING.md), rolling right against right gives your rival all seven points. Down against that same right puts you one behind, yet lets you force the win. Compare both replies before judging a roll by its immediate score.

## What changed in the replay study?

Each row uses 64 neutral Expert matches per version at seed 241214. For each participant, try every alternative at their last decision with multiple forward actions. **Better** counts seats where some change improved the match outcome against the same rival commitment. **Fixed** counts seats where a bounded search proved the result independent of every remaining forward action. Both columns are out of 128 seats per version. A missed guess counts as an opportunity in hindsight.

| Table | Draws before → now | Better before → now | Fixed before → now |
| --- | --- | --- | --- |
| The Procession | 10 → 9 | 18 → 17 | 92 → 94 |
| The Ticker | 7 → 5 | 0 → 22 | 30 → 14 |
| Afterimage | 64 → 14 | 0 → 44 | 0 → 48 |
| Gomoku | 34 → 34 | 0 → 0 | 68 → 0 |
| Veiled Five | 64 → 64 | 0 → 0 | 128 → 0 |

In The Procession the player policy changed. The scoring stayed the same. In the earlier Afterimage, every change of outcome in this sample turned a draw into a loss. Now revisiting a shared position can reveal a way to win. In Veiled Five, taking out the guaranteed draw at the end leaves the study examining a larger board. All 128 final choices there are now unresolved under the search limit. All 64 Expert games still drew.

The neutral study does not use a resident’s qualification priorities. The Opal example has a separate test in the championship. None of these simulations measure human preference or learning.

From the repository root, compare the current output with the [baseline counts](checks/closing-study.ndjson).

~~~sh
for table in stairs stock memory five blind
do
  node scripts/closing-study.js --game="$table"
done
~~~
