# The Twelve

Twelve guests enter. One leaves with the title. The same seat number stays with you through every change of table. Tournament pieces are separate from your house balance. The champion earns ten house pieces once.

## The programme

1. Three groups of four open with Crown & Ash. The four places pay 6, 4, 2 and 0. If two guests tie for second, each receives 3. A four-way tie pays 3 each.
2. Play an individual duel, then play the same game against a different rival on day three. You switch sides. Each win pays 6 pieces, a draw pays 3 each and a loss pays 0.
3. The top four on the board are safe. The other eight play four elimination duels. A play-in draw goes to the higher qualifier. No pieces are awarded in these duels.
4. Find a teammate or enter the automatic draw. Two teammates play separate tables against one opposing team. Compare the two results together. If your team wins more games, you each earn 6 pieces. A tied contest pays 3 per person. The losing pair earns 0.
5. Play yesterday’s teammate in a personal duel, changing sides again. The top two qualify for the semi-finals. The bottom two leave. Places three through six play for the remaining two spots. Elimination draws favour the higher qualifier except in the Opal Exchange play-off of a new edition III season. There, the first player to buy a jewel advances on a draw. If all eight lots are discarded, the higher qualifier advances. The table itself stays a draw. See [the paired play-off study](OPAL-CUT.md).
6. The semi-final winners meet across three different games. A win scores 2 series points and a draw scores 1 each. The higher qualifier takes a tied series. The last game is skipped precisely when no result can change the champion.

The board compares pieces first, then individual match wins and finally the lower numbered seat from the shuffled draw. Elimination ends your run for the title. You can stay for the results and advance the remaining competitions with the other viewers.

## What a deal changes

**Cover** protects the two of you on days two, three and five. Choose a guest at a different table. If you win and they lose, they receive 2 of the 6 pieces you earned. If they win and you lose, you receive 2. Any other combination leaves your earnings unchanged. For example, if you start two points above the cutoff, the insurance could save you. Giving up two points on a win might also cost you a bye.

**Notes** are a separate choice on days three and five. The dealer can introduce you to the guest who just played your new opponent. If you agree, each receives a short account of what the other personally saw. No hidden hand or unplayed card changes hands. The rival can change tactics. Consult the report from the table rules during play. See [two day-three exchanges](REPORTS.md) where the same opening read helped one player and hurt another.

**Partnership** commits two seats to a joint result on day four. The order of the invitation gives no advantage in seating. A strong partner can save your team today and take the points from you tomorrow. The draw matches unpaired guests.

Ready closes unanswered invitations involving your seat. A signed agreement survives readiness. A stand-in preserves a departing guest’s place in the draw while anyone remains. Your chronicle shows the public scores, your agreements and links to your own game records. Other players cannot open those records from their copy. Your profile keeps the most recently completed chronicle while the underlying match history has its own retention policy.

## Implementation checks

- `public/programme.js` supplies the schedule, board order and payout calculation used by the house and the illustrated examples.
- `server/twelve.js` advances the draw once per resolved fixture. Readiness and match records are handled by the existing house. Ten or eleven stages should produce 33 or 34 matches.
- `server/accords.js` distinguishes private replies from scores. A report is reconstructed from resolved observations. The public sheet and each guest’s chronicle use separate field lists.
- `server/rivals.js` gives residents different preferences for risk, partnerships and sample size. The [resident study](RIVALRY.md) compares their choices across matched seasons and shows two championships where cover changed who got through.
- `node --test tests/twelve.test.js` checks payouts and offers, paired fixtures, invalid results, the privacy of notes, stale reports and all final continuations. The total of all tournament pieces is 36 after the first day, 108 after day three and 156 at the end.

A fair draw is different from a fair game. Track wins by seating position and split ties out of win rates. To assess the social experience, play a session with familiar rivals, record what you expected a signed offer would change, and compare that expectation with the chronicle. Only the participants can say whether they want to meet for another season.

### The gallery

After any completed game of a new final, go to **Season chronicle → Watch the reveals**. Even after elimination, you can scrub through the public plays, check the score after each reveal and see what decided it. Arrow keys step through the rounds. Back to result returns to the same game. A finalist can also use **Review my moves** for their private decisions.

Older seasons, partial records and forfeits retain the result without a reconstruction. See [the record boundary](RECORDS.md#final-table-reveals).

### Try a season decision

Open **The Twelve → Try a season decision**. Read the standings before the duels and either sign for cover or play alone. After choosing, compare your finish with the recorded deal. Both trials use the signed season for every later round. Only the current cut is recalculated. The sample chronicle never replaces a personal one.

These are synthetic fixtures exported from the December league experiment with its mixed roster, variant 1 and one season per seed. Each [sample](../public/study-books.js) is a single seat’s projection, with no private match identifiers or live accounts. To reproduce the captures at the experiment revision, run `node scripts/twelve-league.js --mode=mixed --seed=817015 --count=1 --variant=1 --book=7` or change the seed to 817412 and the seat to 8. Later revisions of the bots can produce different votes and bids. The two published projections and the live settlement in `node --test tests/recut.test.js` keep the original question reproducible.

* Mercer faced Juno on day three. Signed cover dropped Mercer from third to fifth, so a 7–6 win still meant a play-in. Sable, who received the pieces, eventually won the season.
* Iona faced Edda, her previous partner, on day five. Cover paid for by Juno raised Iona from seventh to sixth. The two met again in the semi-final.

The other results stay fixed while you change the contract. A different bracket would need another set of games.

### Play a reported opening

Go to **Try a season decision → Read a report**. You can open with any rank from one to eight. The only hand shown before you choose is the one your source saw yesterday. Both players start today with all eight ranks. You can switch between Noor and Silas without seeing either result first.

The two duels come from the same day in [one synthetic season](REPORTS.md). Only the selected card changes. Both residents play on from there, with their original reports and decision streams. Every other table keeps its recorded result. A rank of four or better skips the play-in. The exercise stops at that cut.

**Try a six in each seat.** In one duel it ties the opening. In the other it scores three points and the player jumps from fifth to first after a 9–8 win. Open **All eight rounds** to see what the move costs later. Winning the opening exchange alone does not settle the match.

Run `node scripts/report-trial.js` to reconstruct all sixteen lines from edition I, seed 31. This exercise uses the earlier Procession policy so the published hands continue to match. It verifies that choosing seven in these two fixtures gives exactly the same eight rounds as muting the recipient’s report. Other openings and other opponents can change how the report is used later. `node --test tests/report-hand.test.js` checks the recorded hands and every intermediate score through the live dealer even if resident policies change.

### Bid for the third Jade

Open **Try a season decision → Juno’s bid**. With four coins left, how much would you pay for a jewel worth five points? Check the first five lots, both purses and the order of the remaining jewels. Iona’s sixth offer stays sealed until you choose.

Replay any of the five bids against Iona’s recorded offer. Then change her offer by one coin. Both residents play the last two lots from the new position. **Recorded season** always follows the original result. The exercise recalculates only the play-off.

This edition III example uses a synthetic season. At revision `dcfe38c`, run `node scripts/twelve-league.js --mode=priority --edition=3 --seed=3340005 --count=1 --variant=1 --book=7` to see Juno’s finish. Replace `--book=7` with `--trace=yes` for the public bids in the second draw, stage 7, table index 1. The browser needs only public plays and scores. Run `node --test tests/juno-bid.test.js` to check the actual bids, balances, scores and optimal mix across the ten replays.

### Play for the small crown

Open **Try a season decision → Crown**. Sol has three points. Nobody else has scored. Your five and seven must cover the one-point crown and then the four-point crown. Try to take second place. Once you choose, you can reverse either your cards or Sol’s. **All seven rounds** shows how each place was won.

After playing either card against Sol’s 3, expand **Where three pieces led**. In a separate simulated draw Mara held your cards. The next two matches finished the same way, but the extra pieces changed her placement, her next opponent and how far she went. [Follow the season and inspect all 1,200 paired draws](CROWN-COALITION.md).

This is a constructed day-one table. The cards left in every hand follow from the five public reveals. Iris and Mara keep their choices when you change yours. The game uses the same prize and placement rules as the season. Run `node --test tests/crown-choice.test.js` to check all sixteen possible endings against the dealer.
