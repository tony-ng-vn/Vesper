# When could you still change the outcome?

**Frozen baseline · 12 December 2026 · Vesper `1c9282a`**

For changed tables, start with [the replay companion](PLAYBOOK-NOTES.md) or read the [current register](GAMES.md). A revised table or resident can change which decisions matter.

In a Crown & Ash replay, the score is 7–3 before round six. Your two remaining ranks are 2 and 3. Playing 2 finishes 7–4. Trying 3 against the same rival finishes 7–6. Checking **both** orders of the rival’s cards shows that you win either way. To find the decision that earned the win, go back another round.

Compare three very different runs of 64 draws each. In **Veiled Five**, every tested final choice was already too late. In **The Ledger**, either side could still throw the draw away. In the archived **Afterimage**, two players with perfect recall can always choose the same strongest hand. The fix for a disappointing ending depends on which of these situations you are in.

## How to use this guide

Open **Review moves**, find your last decision with at least two forward choices, then ask the question for that table. For bidding and card swaps, see the [interactive review tools](RECORDS.md). The [game register](GAMES.md) gives room names, seat counts and full rules. The [opening study](STUDY.md) and [source ledger](RESEARCH.md) cover earlier rules and inspirations.

The counts describe synthetic play at revision `1c9282a` in Vesper. Each seat contributes at most one choice per game. A choice means a single action, such as selecting a destination after picking up a piece. Skip forced moves and editing controls. The denominator excludes seats that never had a qualifying decision.

- **Changed** means trying at least one other action changed win, draw or loss with the same opposing commitment and Expert play thereafter. A lucky guess can change a result. A worse outcome counts too.
- **Fixed** means every forward line from that position ended with the same result, even after varying both sides’ moves. This uses the actual deal, including hidden facts. The player may have had no way to know.
- **Unresolved** is the remainder. The tested alternatives preserved the result, but another continuation, a random draw or the search limit prevented a proof. A zero in both columns is inconclusive.

The numbers describe the match outcome alone. Points, placement in a group, qualification and later season rewards can still matter. The five-question tables mostly test a particular skill. Their counts reflect how often another answer changed the result, with no measurement of human difficulty.

## Season 1 · The Invitation

| Room · table | Changed | Fixed | A question for your replay |
| --- | ---: | ---: | --- |
| I · Crown & Ash `crown` | 94/128 | 4/128 | **Place your last two ranks beside both prizes. Which pairing can burn the more valuable one?** Swap them in [Review moves](RECORDS.md). The comparison holds rival orders fixed. A third player can change the winner even when they cannot catch the leaders. |
| I · Nine Men’s Morris `mill` | 2/128 | 58/128 | **Would taking a fourth stone help a rival escape?** A side reduced to three can fly across the board. Count blocked exits before capturing. Even [strong openings](OPENINGS.md) can have a punishing reply. |
| I · Meridian `orbit` | 17/128 | 102/128 | **Could a cheap tile bracket their five?** Taking a five off the rival and gaining it yourself swings the margin by ten. [Covered values](../tests/bots-coach.test.js) disappear under counters, so remember the original five. |
| II · Knight’s Tour `tour` | 0/64 | 64/64 | **When did the tour first become impossible?** All complete tours start on A1’s colour. [C1 to B3](PUZZLES.md) strands the route despite five exits. Both final choices can succeed after careful earlier play. |
| II · Cryptogram `cipher` | 0/64 | 0/64 | **Could an impossible guess teach more than a possible one?** After three exact matches on 1234, [1245](CODES.md) leaves at most two candidates. Leave a turn to submit the solution. The dots give counts, never locations. |
| II · Anagram Hall `word` | 100/128 | 6/128 | **Which candidate needs a letter twice?** Cross out one tile per occurrence, especially for MIRROR. The fixed word bank rewards recognition after repeated visits. |
| III · Twins `pairs` | 62/128 | 64/128 | **Had either of you already shown its mate?** Rebuild a map beyond the six visible notes. A [deliberate miss](TWINS.md) can protect a lead. A lucky hidden flip in a different ending is weak evidence of a mistake. |
| III · Three of a Kind `dice` | 22/128 | 86/128 | **Would a small die complete a run?** With 1, 2, 3, 6, discard the six. A straight beats every high trio here. You can improve your hand in a round the rival cannot lose. |
| III · Over / Under `small` | 98/128 | 14/128 | **Can you protect your own card while predicting theirs?** In the final round, matching the dealer guarantees one and denies their guess. Your call still matters. Count their unused ranks on each side of the dealer. |
| IV · Looking Glass `mirror` | 107/128 | 6/128 | **Were you checking only the middle columns?** Compare 1 with 6, 2 with 5, then 3 with 4. [All three pairs](../tests/mirror.test.js) can break. Solving the old fixed pair teaches a bad shortcut. |
| IV · Lost Portraits `recall` | 102/128 | 6/128 | **What was the pair containing position seven?** Chunk eight symbols into four pairs. Count from one. The client already receives the sequence and question together, so this tests memory under an honour rule. |
| V · The Granary `sow` | 33/128 | 84/128 | **Could taking one earn you the next pick?** From 9–10 in [round four](GRANARY.md), D4 ties the score and B4 then pays seven. Taking two loses. A double turn follows from the starter rule. |
| V · The Spire `tower` | 99/128 | 8/128 | **Did you multiply the running total or just the last floor?** Start at the bottom. With 3, +2, ×4, −1 you reach 19. The same operation order repeats, so practice mostly improves arithmetic. |
| VII · Velvet River `river` | 17/128 | 94/128 | **Which discard leaves the best fifth card?** Compare kickers after matching the hand class. [A jack can beat a ten](../tests/ruling.test.js) in an otherwise tied pair. You never see the rival’s discarded card. |
| VII · The Last Draw `draw` | 29/127 | 0/127 | **What was the risk on your next draw?** Three safe cards leave three voids among eight cards. On your last turn, compare the amount needed to win with the pot. The next turn gets a fresh deck. |
| VII · Twenty One `twenty` | 63/128 | 0/128 | **Did you need another card to beat a known total?** The second player can stop one past the target. [Opening with 17](STUDY.md) is a different calculation. Alternate seats to compare stopping decisions. |
| VII · Afterimage `memory` | 128/128 | 0/128 | **Which two positions produce your strongest five?** There are 15 pairs. Two perfect evaluators of this shared deal always tie. Changing the last answer can turn a draw into a loss without revealing a route to victory. |
| VII · The Procession `stairs` | 36/128 | 92/128 | **Can reversing your last two ranks change the winner?** One down with 7 and 8 against 4 and 6, playing 7 first wins by three against 4 first or loses by two against 6. An [unseen shuffle](../tests/bots-endings.test.js) defeats pattern reading. |
| XVIII · Brass Balance `scale` | 102/128 | 4/128 | **Which weighing removes the other two objects?** Add readings one and three, subtract two, then halve. Once you know which objects cancel, every question uses the same method. |
| XVIII · Sum of Stars `sum` | 91/128 | 8/128 | **Did you count a diagonal in both directions?** Sweep eight horizontal, eight vertical and eight diagonal triples. Segments overlap, reversed copies count once. [Review](../public/patterns.js) names their endpoints. |
| XVIII · The Impostor `difference` | 105/128 | 2/128 | **Where did you first see the repeated mark?** Scan in reading order and check both locations. Seven distinct marks fill eight slots. Successful play depends on visual discrimination, with little strategic variation. |
| XVIII · The Circuit `relay` | 0/128 | 0/128 | **Which press did your partner already make?** Assign different parts of the [five-press solution](../tests/teacher.test.js). Two presses cancel. Every solution takes an odd number of presses, so only the starter can finish. |

## Season 2 · The Council

| Room · table | Changed | Fixed | A question for your replay |
| --- | ---: | ---: | --- |
| VI · The Covenant `pact` | 101/128 | 0/128 | **What could still change a five-point lead?** Only a lone betrayal moves the margin, by five. Betraying throughout guarantees at least a draw. These matches omit promises, reputation and any cost of breaking them. |
| VI · The Masquerade `veil` | 43/128 | 52/128 | **As Keeper, could predicting the true seal protect a two-point lead?** In the last round a hit costs three. The bonus salvages a draw. [Resident claim rates](MASQUERADE.md) say little about a human bluff. |
| VI · False Witness `claim` | 28/128 | 75/128 | **On a claim of nine, does challenging even risk a worse margin?** Trust concedes nine. A challenge concedes eight on truth or wins six on a lie. The same logic fails on smaller claims. Review [closing examples](../tests/witness-review.test.js). |
| VIII · Silent Auction `bid` | 69/128 | 23/128 | **Could a cheap early lot cost you the last two?** Track both purses. Unspent coins expire, so a last-lot bid above the rival’s whole purse guarantees it. The [bid drill](AUCTION.md) tests resistance to a reply. |
| VIII · The Ticker `stock` | 56/128 | 30/128 | **Would sharing a nine make the five a better pick?** In this edition both get four when sharing nine. From day four, known nine maximises the daily score gap against every rival choice. Repeating price discovery leaves little uncertainty. |
| IX · Cloister Garden `garden` | 75/128 | 32/128 | **Would a one beside two friends beat an isolated four?** Yes, its two neighbours add four. Leaving a connector to your rival can cost more next turn. [The reply check](../tests/teacher.test.js) covers only one answer. |
| IX · Ramparts `walls` | 24/128 | 87/128 | **How much are you giving away with the tile you take?** A five beside a free four gains just one in margin. A tie between [possible walls](RAMPARTS.md) follows a fixed direction order. Old records used different scoring. |
| IX · High Ground `stack` | 24/128 | 0/128 | **If you cover now, can they cover back?** The second layer is safe for one reply. A third layer locks it. A [past longest line](HEIGHTS.md) can outlive its stones, so inspect visible tops. |
| IX · Pilgrim’s Path `trail` | 27/128 | 73/128 | **Is the high tile a dead end?** Count exits from both heads. One side can keep moving after the other gets trapped. The 24-move cap can cut off a promising detour. |
| X · Veiled Five `blind` | 0/128 | 128/128 | **Can you name the owner of your oldest blocking stone?** Replay the placements from the start. Perfect recall reconstructs ownership. The 64 full-board draws reflect these two policies. A different opponent can forget a block. |
| X · Three Locks `lock` | 0/64 | 0/64 | **Could two copies of the same digit explain that clue?** Each occurrence accounts for at most one match. After 123 misses completely, 27 codes remain. A [probe outside the survivors](CODES.md) can save a guess. |
| X · Loadstone `weights` | 69/128 | 0/128 | **Does the load just meet the limit?** At eight, five beats three, yet five loses to four. Count the spent weights before choosing. The last limit is still random when you spend your penultimate weight. |
| XI · Gomoku `five` | 27/128 | 68/128 | **Can one move open two different winning gaps?** Count distinct squares, since two lines sharing a gap can be stopped together. A [tactical reply](../tests/bots-coach.test.js) does not settle the entire 11×11 opening. |
| XI · Liar’s Dice `doubt` | 81/128 | 0/128 | **How many more copies of the named face must be hidden?** With none showing, a claim of one needs a hit among three dice. That happens on [91 of 216 rolls](BLUFF.md) before accounting for what the bid reveals. |
| XI · Keystone `pyramid` | 111/128 | 4/128 | **Which two stones support the gap?** The missing stone is always internal. Add the two underneath it. The height of the pyramid suggests more inference than any one question needs. |
| XIX · Borrowed Time `bells` | 64/128 | 32/128 | **Can you still win a later bell after tying this one?** Both seats spend the offer. Save enough to exceed a rival’s remaining time by one when that bell matters. [Final-bell tests](../tests/bots-endings.test.js) assume the displayed budgets. |
| XIX · Bagh-Chal `goats` | 50/128 | 11/128 | **Will this placement open a landing square for a tiger?** Check the square beyond each goat. Four captures make every jump urgent. Switch roles on replay. [Movement memory](BALANCE.md) can avoid a cycle without proving either side wins. |
| XIX · Lantern Hunt `hunt` | 127/127 | 0/127 | **Can a deliberate miss split the remaining targets evenly?** After C3 shows five, [A1](LANTERN.md) separates the four candidates into pairs. The next player sees the clue too. A lucky direct guess can disguise that cost. |
| XIX · The Rolling Die `cube` | 40/128 | 53/128 | **Which face will be on top when the routes meet?** On the same ordinary tile, one takes all seven points against six. The finish forces a meeting. The [paired course](ROLLING.md) changed the opening problem. |

## Season 3 · The Reliquary

| Room · table | Changed | Fixed | A question for your replay |
| --- | ---: | ---: | --- |
| XII · Crosswind `race` | 10/105 | 0/105 | **Could you bank 30 before giving up the dice?** A winning bank ends the race immediately. On turn 24 any lead suffices. Another roll risks the entire pot even when the lead is safe. |
| XII · Labyrinth `maze` | 0/64 | 0/64 | **How many moves can you still afford to waste?** The generated route takes eight steps. A reversal consumes two of the eight spare moves. Count obstacles as well as the remaining distance. |
| XII · The Well `risk` | 21/128 | 0/128 | **How many stones produced your current pot?** Two stones leave a 3-in-8 collapse risk. Four stones leave 5 in 8, even at the same total. A losing last bank guarantees defeat. |
| XIII · Thread of Gold `path` | 0/128 | 61/128 | **Which player can always take the paired neighbour?** On a 5×5 board, starting on A1’s colour lets the second player pair the rest along a [snake path](BALANCE.md). The random start balances roles over many deals. |
| XIV · Order of Nine `magic` | 89/128 | 12/128 | **Could a covered tile unlock the question mark?** Find a line with two known numbers, even away from the gap. [Sixteen of 252 masks](PUZZLES.md) need this extra step. Repeated layouts reward recognition. |
| XIV · The Census `rect` | 103/128 | 6/128 | **Did you include single cells and overlapping rectangles?** There are ten row spans and ten column spans. Sweep the 100 combinations systematically. The review names just the first few hits when there are many. |
| XIV · The Embassy `flags` | 99/128 | 6/128 | **What separates two similar flags?** Compare stripe width, order and emblems. The [signal descriptions](../tests/patterns.test.js) help check the visible clue. The small repeated bank measures familiarity with these flags. |
| XV · Eclipse `eclipse` | 0/64 | 0/64 | **Which two presses cancel, even far apart in time?** Order never changes the final lights. All [512 press subsets](../tests/teacher.test.js) give different boards. Every fresh puzzle has a five-press solution within the fifteen-press limit. |
| XVI · Silent Order `order` | 0/64 | 0/64 | **Could a single misplaced digit explain four exact matches?** No permutation moves just one element. Compare two guesses differing by one swap. Six guesses [suffice](CODES.md) with careful splitting, even if probes must fit. |
| XVI · Golden Mean `formula` | 54/128 | 48/128 | **Is taking the best arithmetic pair also the best denial?** With three fives against 32, [blocking fours](GOLDEN.md) can beat claiming ones. Equal distances reward fewer digits. A perfect calculation cannot predict the rival claim. |
| XVI · The Oracle `oracle` | 111/128 | 0/128 | **With two candidates, does a question buy anything?** An immediate guess can win, and a miss leaves one candidate. Replies are private. The [opening advantage](STUDY.md) survives even expert questioning, so swap seats. |
| XVI · The Great Square `seven` | 0/64 | 0/64 | **Which swap repairs two lines without reopening a third?** All sixteen lines need 175. Try fixing one misplaced tile at a time against a known solution. A complete scramble is different from the opening six swaps. The clock still matters. |
| XVII · Gold Standard `bound` | 56/128 | 43/128 | **Can matching a bid fill the last missing colour?** On blue six, matching two buys three units each for two. Three against two takes six for one. [Older receipts](GOLD.md) charged full price and discarded ties. |
| XVII · Star Chart `route` | 0/64 | 0/64 | **Can you reach the star exactly from this number?** Mark legal landing squares first. Undo can repair a detour before the twelfth step. A short overshoot still misses, even beside the star. |
| XVII · The Last Fence `fence` | 21/128 | 55/128 | **Could giving two squares away win the next chain?** In the [B3 position](FENCE.md), declining an immediate square wins 7–2. Taking it loses 4–5. Evaluate who must open the next chain. |
| XVII · Constellation `constellation` | 35/128 | 4/128 | **Where can the second path still cross the board?** Trace a moon route before laying suns. On [84 of 208 charts](CONSTELLATION.md), every shortest sun route blocks its partner. The two step counts are separate. |
| XX · Opal Exchange `gems` | 63/128 | 19/128 | **How much does the same jewel pay your rival?** A third copy pays five. Denying it with a tie can matter more than collecting your first. Only the winner pays. The last sale has no saving incentive. |
| XX · The Quarry `cubes` | 102/128 | 4/128 | **Did you count a tall stack as one visible top?** Sum column heights by row and check the four subtotals. The diagram represents heights, so the task tests careful addition more than spatial reconstruction. |
| XX · Guild Marks `bingo` | 70/128 | 26/128 | **How many lines would the centre finish for either side?** Four lines through the centre can make one tile worth [17 points](../tests/ruling.test.js). A tie denies the square but costs both bids. Future tile order is hidden. |
| XX · The Ledger `ledger` | 128/128 | 0/128 | **Can staying further below 25 force a bust?** In the [16–24 position](LEDGER.md), choosing 18 or 20 can win where 24 loses. All 64 matches here drew. Every tested last choice could still throw the draw away. |

## Verification and limits

The [study script](../scripts/closing-study.js) uses the actual dealer, neutral Expert policies and the [private record path](../server/records.js). The [per-table results](checks/closing-study.ndjson) include baseline outcomes in first-seat win, draw, second-seat win order. For solo and cooperative games those columns mean success, draw and failure.

- **3,904 matches** covered all 61 entries, 64 deals apiece. Group Crown, cut advantages, named rivals, chat, clocks and disconnects were outside this run.
- **74,856 decisions** were checked for legal menus, chosen IDs and before-and-after scores. Owner projections were checked against their own event lists, and an unrelated viewer got no record. For **10,944 simultaneous rounds**, the first seal left the other seat’s projected view unchanged. This checks the observed records, without certifying every hidden-information boundary.
- **7,271 final choices** were replayed unchanged first, checking winner and score. Testing **46,380 alternative actions** changed the result for 3,285 choices. Some alternative improved the result for 474, including guesses about hidden positions. These are hindsight comparisons.
- **1,654 positions** had a fixed result. In 813 of those, trying a different action still moved the final score. **2,332 positions** remain unresolved.

Each revision has separate random streams for the dealer and both seats. Both policies are consulted before overriding one action. Later positions and the uses of later draws can differ. The proof search uses the dealer for every branch and stops on a different result, any new chance draw, 512 transitions or 32 actions of depth. It excludes Back, Undo, Reset and Shuffle, so a player may still be able to revise an earlier choice.

Use Node 24 at the repository root. The study was written after the sampled revision. Copy it beside those earlier rules in a temporary directory. The last command prints the Crown example. Trial and seat numbers start at zero.

```sh
run="$(mktemp -d)"
git archive 1c9282a package.json 'public/*.js' 'server/*.js' scripts/bot-tools.js | tar -x -C "$run"
cp scripts/closing-study.js "$run/scripts/"
node "$run/scripts/closing-study.js" > "$run/counts.ndjson"
diff -u docs/checks/closing-study.ndjson "$run/counts.ndjson"
node "$run/scripts/closing-study.js" --game=crown --trial=3
```

The archive freezes one version. Later changes to rules or policies can legitimately move these counts. The checks run in process. They do not measure browser rendering, server recovery, player enjoyment or learning over time.
