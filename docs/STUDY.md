# Choosing a Vesper table

**For a deciding duel**, try Lantern Hunt if the participants know the distance rule. Optimal play gives each side half the initial chances. A perfect opening still leaves the other player a difficult decision. For a longer contest try Borrowed Time, then swap seats and ask each player which bell they conceded deliberately.

**For a rematch worth discussing**, give the players opposite roles in Bagh-Chal. Compare where the first goat went. Or try the [two-square sacrifice](FENCE.md) in The Last Fence. The latter has a forced winning seat on a fresh board. Reserve it for study or play two legs.

**For a group**, Crown & Ash allows a losing player to change which rival wins. Decide before the match whether negotiated help is welcome. A season that resolves a draw by standings also changes the objective of a duel. A protected leader can settle for a draw in The Covenant. In [The Rolling Die](ROLLING.md) that advantage varies with the two orientations and the gold squares. Even a perfectly fair standalone contest can serve a different purpose in elimination.

## What the register covers

Each row refers to one game in the [playable register](GAMES.md). The [source ledger](RESEARCH.md) uses a different list. A reference such as 2.7 means row seven of its season-two table. M7 means the seventh additional mention. References mark related mechanics, often just one exercise within a larger contest. Follow the source row for missing components and uncertainties. The source ledger relies on secondary summaries and leaves broadcast fidelity unverified.

* **49** playable entries have a connection to **38 of 47** dedicated references or **9 of 14** additional mentions. The same reference can appear in multiple rows.
* **10** rows marked House have no assigned source in that ledger. **Two** more, The Well and The Procession, have only a distant comparison. All four references marked × count as gaps, including the extra comparisons attached to The Last Fence and Anagram Hall.
* Five further dedicated references have no close table at all. These are 1.7 Zoo, 2.1 Corrupt Police, 2.2 Remove One, 2.5 Halloween Monster and 3.15 Card Janggi. The other unassigned mentions are M1 Dice Poker, M2 the unspecified prison family, M3 the prediction side bet, M6 the separate grass puzzle and M8 the piece puzzle.

For a second look at all 61 tables, the [replay guide](PLAYBOOK.md) examines which final choices could still affect a match. See [later rules](PLAYBOOK-NOTES.md) for changed auctions, closing plays and memory hands.

## Reading the numbers

**A / draw / B** counts 64 original Expert-versus-Expert games per table with neutral names. A is the opening seat in sequential games. For sealed choices, the first packet should confer no information advantage. For solo and cooperative games the outer numbers count successes and failures. In the two cooperative games both partners share the result.

**Worse / better** counts how often a different first decision changed the acting player’s outcome. Each seat separately replaces its first choice among at least two forward actions with a different uniformly sampled option. Then both policies resume, free to react. A win beats a draw, which beats a loss. Shared challenges use team success. The normal denominator is 128 alternatives per row, or 64 in solo play. The Last Draw, The Well and Lantern Hunt had 127. Crosswind had 106. We skipped 25 seat trials that never offered two forward choices.

These are matched examples at revision `7fe15bf`. The archive preserves the earlier Ticker, Afterimage and full-board draws, Ramparts scoring, High Ground covers, Granary turn order, Golden Mean deal, Gold Standard payments, Rolling Die course, Constellation layout, Looking Glass generator and opponent policies. The tactical notes link to the separate studies of revised play. A match point in those studies counts a win as one and a draw as half. Randomness, heuristic mistakes and the order in which later draws are consumed all matter. A changed result does not establish a better strategy. An unchanged result can hide a different score or plan. Human enjoyment and human skill are unmeasured. The strategic recommendations are judgments. Exact claims have separate calculations below.

All duels have exactly two sides. In isolation, deliberate cooperation can arrange a concession or draw where the rules permit it. There is no third player to crown. A season can add that incentive by making another table’s result matter. Group Crown & Ash has a direct example below. The solo and partner games have different objectives and are grouped separately.

### Sealed ranks and budgets

| Game | Ref | A / draw / B | Worse / better | What you know and choose | Tactic and limit |
| --- | --- | ---: | ---: | --- | --- |
| `crown` Crown & Ash | House | 21/28/15 | 57/31 | Each seat spends 1–7 once. The whole prize order and earlier ranks are public. High takes crowns, low takes ash. Only a tie at the winning extreme burns a prize. | Read both ends of the rail. In groups a player already out of reach can choose which leader to block. Try the 7–7–0 case below. |
| `stairs` The Procession | ×3.13 | 22/13/29 | 33/41 | Each 1–8 hand is public by subtraction. A one-step undercut earns 3, a larger gap gives the higher rank 2. | A shuffle guarantees half the expected match points. After 8, 7, 6 the rival may [bait your 4 with a 3](PROCESSION.md). Responding with 2 catches the trap but loses to 5. |
| `small` Over / Under | 2.13 | 21/30/13 | 60/21 | Play six of eleven ranks. Both secretly predict high or low against the same dealer while committing their own rank. A correct prediction scores 2. | Matching earns 1 and blocks the rival’s prediction. On a miss, the new scores let you infer it from the two exposed ranks. Repeated dealers can remove that shield. |
| `weights` Loadstone | 3.3 | 13/38/13 | 56/33 | Each weight 1–7 is used once. Current limit 6–11 is public. The lighter scores on overload, otherwise the heavier scores. | At 11, [opening with 1](LOADSTONE.md) against 6 gives up six points immediately but earns 53.23% of match points with best play afterward. Against 7 it earns 14.94%. |
| `bid` Silent Auction | House | 19/35/10 | 76/13 | Both see all six lot values and current 15-coin budgets. Only the high bidder pays. Equal bids cancel the lot. | An expensive win can leave a free run of uncontested lots. Denial by tying costs nothing, even on the final prize. |
| `bells` Borrowed Time | 2.4 | 23/30/11 | 67/15 | Seven equal bells draw on a visible budget of 20 each. Both pay, including on a tie. The next allocation stays private. | Spend to win the match. A fourth bell settles it. Until then, an overbid can put multiple bells beyond reach. |
| `bingo` Guild Marks | 3.8 | 26/16/22 | 65/8 | Both pay from 16 and see only the current lot on one shared grid. Tied tiles are gone. Each completed line adds 4 to the tile point. | Remember tied numbers. A remaining coin can turn a crossing into 9 points or block two lines. No one sees the pending tile order. |
| `gems` Opal Exchange | 3.6 | 20/32/12 | 75/11 | Only the high bid spends from 18. The visible rail holds three amber, three jade and two onyx lots. A set of k pays k². | Trace the marginal 1, 3, 5. Completing a rival’s third gem can swing five points. Tied offers still discard the lot. Check the [qualification rule](OPAL.md) in an edition III play-off. |
| `bound` Gold Standard | 2.9 | 3/61/0 | 54/45 | Bid 0–4 from 12. Six weighted lots are visible. Score saved coins plus twice the smallest colour total. | The archived law discarded tied lots. [Current auctions](GOLD.md) split them at the matched price. A higher offer buys the lot for the gap between bids. |

### Bluffs, bargains and markets

| Game | Ref | A / draw / B | Worse / better | What you know and choose | Tactic and limit |
| --- | --- | ---: | ---: | --- | --- |
| `pact` The Covenant | 3.1 | 19/31/14 | 73/55 | Six sealed share or betray choices. Earlier choices are public. Only the difference in betrayal counts changes the margin. | Always betraying guarantees at least a draw. Mutual sharing earns 18 each versus 6 each for repeated betrayal. Give promises stakes outside the duel. |
| `veil` The Masquerade | 1.1 | 23/13/28 | 26/15 | Alternate Keeper and Spy for six rounds. The Keeper privately knows the seal, may speak and separately predicts the Spy’s guess. | With two [resident signals](MASQUERADE.md) the first Keeper gets 48.44% at equilibrium. Trust a claim 35.06% of the time as opening Spy, always when tied on the last round. A human message has no known base rate. |
| `claim` False Witness | 3.7 | 26/1/37 | 24/6 | A private 1–9 sets a minimum public claim. Trust pays the claim. A challenge gives 8 for truth or 6 to the accuser for a lie. | [One equilibrium](BLUFF.md) opens with a bluff on 1 or 2, a truthful claim otherwise. The first Witness can secure 52.04% of a match point. Switch seats on a rematch. |
| `doubt` Liar’s Dice | 2.11 | 33/0/31 | 31/6 | Each seat sees three dice. Raise count, then face, or challenge. No wild faces. The opening claimant moves first again if a third round is needed. | A given face appears among the unseen dice with probability 91/216 before bidding. [One evolved opener](BLUFF.md) held 1, 2, 3 and bid one six to induce a particular rival to overbid. |
| `stock` The Ticker | 3.4 | 27/9/28 | 21/28 | Each day choose one firm. Independent 2, 5, 9 price permutations repeat every three days. Sharing halves the payout with rounding down. | In the archived market, picking 9 after day three maximizes the daily margin. In [the current market](TICKER.md) a backed 2 takes both prices against 9. |

### Hands, arithmetic and stopping

| Game | Ref | A / draw / B | Worse / better | What you know and choose | Tactic and limit |
| --- | --- | ---: | ---: | --- | --- |
| `dice` Three of a Kind | 2.8 | 31/3/30 | 21/0 | Discard one of four private dice in each of five rounds. Only kept trios appear in the log. One discard is uniquely best on 1,056 of 1,296 ordered rolls. | Compare class, then sum. Maximizing trio rank is safe against every other hand. Once both know how to rank, dice settle the result. |
| `river` Velvet River | 2.6 | 32/1/31 | 10/0 | Three common and three private cards. Discard one private card and keep the strongest five. Each round is a fresh showdown. | Check all three hands, including every kicker. A weaker hand cannot induce a fold. Five fresh deals test ranking and leave substantial luck. |
| `memory` Afterimage | M7 | 0/64/0 | 128/0 | Both study the same six cards, then select one of 15 remembered pairs against a common three-card flop, over five rounds. | The old high-only deal draws under perfect evaluation. [Afterimage](AFTERIMAGE.md) now rewards the weaker hand on an overlap. At new tables the dealer sends the three shared cards only after you press **Turn over**. |
| `formula` Golden Mean | 1.12 | 6/50/8 | 9/0 | Three private digits and two public pairs. Sealed matching claims cancel. Build left to right. Closest wins, then shortest. Three rounds. | With three 5s against 32, [block the fours](GOLDEN.md) even though ones make 32 against a split. Against one equilibrium, fours earn 53.22% to 6.52% for ones. [Original five-digit play](PUZZLES.md) drew 79.61% of matches under best arithmetic. |
| `twenty` Twenty One | 3.12 | 25/6/33 | 55/0 | The first player draws independent 1–10 values. The second sees the final target. Bust scores zero. A tie is worth half in this calculation. | Stand from 17 when opening. The second seat can chase just the visible target. Optimal first score is 42.51%. |
| `draw` The Last Draw | House | 27/0/37 | 11/5 | Each turn starts fresh with 1–8 and three voids. Revealed cards leave that deck. Four turns each, with public banked totals. | After three safe cards the next bust chance is 3/8. Last to act can bank just enough. Optimal first score is about 43.35%. |
| `risk` The Well | ×3.5 | 18/2/44 | 25/14 | Each player has three turns. Public risk rises by 1/8 per draw. A safe stone pays 1–5. The eighth draw certainly collapses. | The next risk depends on the number drawn, even for equal pots. Banking while behind on your last move can concede. First score about 42.49%. |
| `race` Crosswind | 1.3 | 42/0/22 | 24/12 | A one busts the current turn. Reaching 30 on a bank ends play immediately. Otherwise compare totals after 24 turns. | Bank a winning pot. First access to the finish outweighs the last chase in the stopping model. First score about 56.73%. |

### Boards, movement and control

| Game | Ref | A / draw / B | Worse / better | What you know and choose | Tactic and limit |
| --- | --- | ---: | ---: | --- | --- |
| `mill` Nine Men’s Morris | 1.14 | 11/1/52 | 20/40 | Both see all 24 points, reserves and moves. Place nine, slide, then fly at three. A mill removes an unprotected opponent when possible. | Check whether the closing stone is already part of the line. Corner openings fooled Expert but failed against selected replies. The house draws at 60 quiet moves or 180 turns. |
| `goats` Bagh-Chal | 2.14 | 0/11/53 | 11/61 | Goats place twenty before moving. Tigers can move or jump from the start. Trap all four or take five goats. Both see every piece. | Expert now opens at an edge midpoint. [All twelve tiger replies](OPENINGS.md) left it better placed than the weakest sampled reply to a central opening. Play both roles before comparing strength. House draws limit long chases. |
| `five` Gomoku | 3.14 | 27/37/0 | 59/22 | Public 11×11 free placement. Five or more wins, including diagonals. Overlines count. [Draws](FIVE.md) can now occur before the board fills. | Two distinct winning squares beat one block. An extra friendly stone cannot hurt, so standard strategy stealing rules out a forced second-seat win. A draw remains possible. |
| `blind` Veiled Five | 1.10 | 0/64/0 | 25/2 | A 9×9 five-in-line board replaces ownership with sigils. Turns, placement coordinates and the last six log entries expose the sequence over time. | Keep your own move list. Perfect recall reconstructs ownership. A forgotten blocking stone can cost the game. Expert remembers published placements. |
| `stack` High Ground | 1.13 | 63/0/1 | 7/0 | Four visible tops win on 5×5. Cover a rival stone. A second layer is safe for one reply and a third is permanent. | [Every old opening won within 13 moves](HEIGHTS.md). Try covering C1 beside two locked stacks. A single stone in the fourth square still loses. The revised seat advantage changes with search depth. |
| `garden` Cloister Garden | 1.9 | 40/6/18 | 56/9 | On an open 6×6 deal take eight tiles each. Each friendly orthogonal edge contributes 2 once, when its second tile is claimed. | A two-neighbour bridge adds 4 beyond face value and can deny the rival’s connection. Opening a second cluster spends one of only eight picks. |
| `walls` Ramparts | 2.10 | 64/0/0 | 35/1 | The earlier rule discarded the highest open edge neighbour. A maximum every turn guaranteed at least a draw. First could force a win on all 64 boards. | The [house rule](RAMPARTS.md) gives that tile to your rival and starts the second player with 1. An isolated three can now beat a four beside a three. |
| `trail` Pilgrim’s Path | House | 18/5/41 | 57/16 | Each player starts freely, then moves orthogonally from their own marked head. Blocked players pass. Play stops at 24 claims or a mutual block. | A blocked head never reopens. An early cul-de-sac can cede every remaining pick. Count exits and future path length before taking a five. |
| `orbit` Meridian | House | 38/0/26 | 44/23 | A public 5×5 deal totals 75. Flanking one rival tile transfers it. Its original value disappears under the counter. | Remember high tiles. Stealing a five swings the margin by ten. Every tile ends owned, so 38 wins and a draw is impossible. |
| `sow` The Granary | 2.9 | 58/6/0 | 43/4 | Sow around twelve visible pits. Take the final pit. Both players harvest once per round. The lower total opens the next round. Equal scores switch starters. | The [old order](GRANARY.md) gave the opener a forced win on 99.72% of deals. Best play now draws on 60.34%. A smaller second harvest can buy the next move. |
| `ledger` The Ledger | House | 3/30/31 | 61/9 | Four visible picks each, sharing a row or column with the previous tile. At least two neighbours always remain. Both over 25 draws. | Offer a rival on 24 a line with no ones. [Best play](LEDGER.md) drew 1,531 of 1,536 sample boards. The old Expert gave up the best result on 458 openings. |
| `fence` The Last Fence | 2.10, ×3.9, M11 | 13/0/51 | 16/22 | Both see 24 edges around nine squares. Closures keep the turn. Every opening loses 3–6 to optimal second-seat play. | Give away two squares to control five. In the [worked position](FENCE.md), taking a point loses 4–5. Declining it wins 7–2. |
| `path` Thread of Gold | House | 32/0/32 | 0/0 | One shared trail, no revisits. The initial square is public. Its checkerboard colour is a fair coin. Every move switches colour. | A pairing strategy assigns the winning seat before the first step. With perfect replies an individual deal is decided. Use this to teach matching. |
| `cube` The Rolling Die | 2.3 | 0/64/0 | 0/0 | Both see each die’s position and orientation on a 5×5 board. Seal right or down. Gold doubles the score. On a meeting the lower face takes both. | On the archived course either seat could copy a 31. In the [paired game](ROLLING.md) taking the largest opening face after doubles can give a prepared rival a forced win in 116 of 202 roles. |

### Deduction and shared clues

| Game | Ref | A / draw / B | Worse / better | What you know and choose | Tactic and limit |
| --- | --- | ---: | ---: | --- | --- |
| `hunt` Lantern Hunt | 2.7 | 34/0/30 | 32/27 | On a 6×6 grid each unsearched square is legal. A miss gives both seats the same distance. The four central openings give exact equality. | When C3 reads 5, [search A1](LANTERN.md) even though the lantern cannot be there. It wins 2 of 4 against best replies, versus 1 of 4 for a direct guess. |
| `oracle` The Oracle | 1.5, 2.15 | 38/0/26 | 30/8 | Each knows their own number 1–24 and gets private replies. A question costs a turn. A successful guess ends the duel immediately. | Ask three median questions, then guess randomly without replacement. Under private play the opener wins exactly two-thirds. Equal private rounds remove the advantage. |
| `pairs` Twins | House | 27/8/29 | 23/41 | A shared 4×4 deal contains eight pairs. A match keeps the turn. Misses enter a six-row log, but remembered positions remain valuable. | A [deliberate miss](TWINS.md) can protect a lead. One perfect-recall policy reaches the 90-attempt cap with pairs still hidden in 43.63% of mirrors. Expert takes a pair or uncovers at least one new tile on fresh boards. |

### Five sealed questions

Both seats get the same five puzzles. Each answer is locked privately and each correct answer scores one. Answers become public after both lock. Perfect accuracy from both seats means a draw. Expert deliberately targets 92% accuracy per question, so mirror results mostly measure those lapses. A player can share a solution or miss intentionally. There is no third voting seat.

| Game | Ref | A / draw / B | Worse / better | What you know and choose | Tactic and limit |
| --- | --- | ---: | ---: | --- | --- |
| `word` Anagram Hall | 1.6, ×3.10 | 11/33/20 | 90/1 | Anagrams use six-letter words from a bank of 30. Six candidates are visible. | Sort the letters and check multiplicities. The small fixed vocabulary eventually rewards recognition. |
| `mirror` Looking Glass | M9, M12 | 14/33/17 | 87/2 | Each 6×6 reflection has exactly one mismatched row. The original generator always altered column five. | Comparing columns two and five alone solved every original board. Fresh questions can break any of the three reflected pairs. |
| `recall` Lost Portraits | 1.4 | 21/36/7 | 90/1 | Study one permutation of eight symbols. The visual turn-over asks for a one-based position. | Chunk four pairs. The seat payload combines study material and question. This tests unaided recall only under agreed conditions. |
| `tower` The Spire | 3.11 | 16/34/14 | 92/0 | A four-floor stack always adds, multiplies, then subtracts from bottom to top. | Calculate (bottom + increment) × factor − last. The expression structure never changes. Use for warm-up. |
| `sum` Sum of Stars | 1.15 | 18/32/14 | 84/1 | A 4×4 grid has 24 straight triples. The target is drawn from an existing triple. | Zero is impossible. Count overlapping windows and the short diagonal lines. Extra time mostly buys checking. |
| `difference` The Impostor | 1.11, M9 | 13/34/17 | 92/0 | Eight cells contain seven distinct marks. One appears twice. | Cancel distinct marks as you scan. The symbol set is small, so a repeated match tests attention more than discovery. |
| `cubes` The Quarry | M5 | 15/30/19 | 82/2 | A 4×4 board shows column heights from 0 to 4. Every cube is represented by its height contribution. | Sum rows once each. No mental rotation or reconstruction of obscured columns is required. |
| `scale` Brass Balance | 1.8 | 13/38/13 | 96/3 | Three visible pair sums determine all three weights. Each weight lies from 1 to 8. | The star weighs half of first plus third minus second. After discovering this identity the remaining questions repeat it. |
| `pyramid` Keystone | 2.12 | 13/38/13 | 95/0 | Only an internal stone can be missing. The two immediately below it are always supplied. | Add just those two. Reconstructing the entire pyramid gives no extra point. |
| `flags` The Embassy | M13 | 14/31/19 | 86/1 | Six options come from 18 flags. A fresh draw can repeat a target. Descriptions identify visible features. | Compare stripe order on similar flags. Repetition rewards recall of this bank. It gives limited evidence of general geography. |
| `magic` Order of Nine | M14 | 14/29/21 | 86/1 | A 3×3 square has one query and two dots. All eight lines sum to 15. The centre is always 5. | [236 of 252 masks](PUZZLES.md) have two visible numbers in a line through the gap. For the other 16 find a dot first. In exile, matching the Keeper cannot restore a seat. |
| `rect` The Census | 3.2 | 20/26/18 | 80/1 | A 4×4 board has 100 axis-aligned rectangles. All values are positive and the target lies from 4 to 11. | Fix a top and bottom, then slide across columns. Stop extending a rectangle as soon as it exceeds the target. |

### Solo challenges and partnerships

The first eight rows are solo. The Circuit and Constellation give partners a shared result. A player can waste moves or block the team, but cannot earn a separate win. The first three code challenges allow eight guesses each.

| Game | Ref | A / draw / B | Worse / better | What you know and choose | Tactic and limit |
| --- | --- | ---: | ---: | --- | --- |
| `cipher` Cryptogram | 3.17 | 64/0/0 | 0/0 | Four distinct digits from six give 360 secrets. Feedback reports exact and displaced counts without positions. | After 1234 gets three exact matches, [try 1245](CODES.md). It cannot win now, but always leaves one or two possibilities. Five guesses suffice from a fresh start. |
| `lock` Three Locks | M10 | 64/0/0 | 0/0 | Three positions allow repeats, giving 216 secrets. Each occurrence contributes at most one match. | After 123 gets a blank clue, all 27 strings over 4–6 remain. [Testing impossible answers](CODES.md) cuts the best worst case from six submissions to five. |
| `order` Silent Order | 2.15 | 64/0/0 | 0/0 | Five digits used once give 120 orders. Feedback counts fixed positions alone. | Four exact matches are impossible. A swap changes only two positions. [Six guesses](CODES.md) suffice even when every probe must still fit. |
| `tour` Knight’s Tour | M4 | 64/0/0 | 26/0 | Visit all 25 knight squares once. Every move changes colour. The board has 13 squares of one colour and 12 of the other. | All 1,728 directed tours start on A1’s colour. [C1 to B3](PUZZLES.md) leaves five legal moves and zero finishes. Try A2 for 28. |
| `maze` Labyrinth | House | 64/0/0 | 0/0 | The generator carves a monotone eight-step route through a 5×5 obstacle grid. Sixteen steps are available. Revisits are legal. | Work backwards from the exit. The eight spare steps allow four two-step reversals before the shortest route becomes necessary. |
| `route` Star Chart | 2.7 | 64/0/0 | 0/0 | Jump exactly the visible number on the current square. A planted route moves only right or down and needs at most ten jumps. | Undo restores the previous step until move twelve ends the run. Mark visited squares to avoid cycles. |
| `eclipse` Eclipse | House | 64/0/0 | 0/0 | Pressing flips a tile and its orthogonal neighbours. The 3×3 board starts from five distinct presses. Fifteen moves are available. | The 512 press masks give distinct boards. Five correct presses are necessary and sufficient. Each repeated pair costs two moves. |
| `seven` The Great Square | M14 | 64/0/0 | 0/0 | Arrange 1–49 into 16 lines of 175. The initial board has six disjoint swaps from a valid square. A full scramble is optional. | Restore a known target by fixing one misplaced tile per swap. Even a full shuffle needs at most 48 swaps this way. The live limit is one hour. |
| `relay` The Circuit | 1.2 | 64/0/0 | 0/0 | Partners alternate presses on the same 3×3 lights puzzle with an 18-press cap. Both see everything. | Agree on a five-cell solution and split the presses. Every solution has odd length, so only the starter can extinguish the final light. |
| `constellation` Constellation | 3.16 | 64/0/0 | 0/0 | Both see a 5×5 chart. One partner joins the suns, the other the moons. No square can be shared. Practice either path. | On the fixed board all 20 shortest sun paths worked. On 84 of the [208 new layouts](CONSTELLATION.md), every shortest sun path fails. Check for a square both paths need. |

## What decides a match

**A losing player can still choose a side.** At Crown & Ash use prizes +3, +5, −4, +4, −2, +1, +2. Seats A, B and C play the first five rows 7/4/5, 4/7/4, 1/2/3, 3/3/2 and 2/1/7. The scores are 7–7–0. C cannot catch either rival even by winning both remaining crowns. Hold A’s last two cards at 6 then 5 and B’s at 5 then 6. C’s 6 then 1 burns A’s prize and gives B a 9–7 win. Reversing C’s cards burns B’s prize and gives A an 8–7 win. An agreement could make those orders predictable. The sealed rules alone give C no advance knowledge of either order.

**Private questions can create a public advantage.** In The Oracle, three median splits leave three candidates. Guess those in random order. For every secret, completion is equally likely on private turn four, five or six. The opener wins six of the nine possible pairs of times. To bound a better reply, allow any binary question. A direct guess covers one secret now and leaves the smaller game next turn. A question adds the next-turn values of both groups. Weight a hit by how many of the three rival finishing times it beats. Backward induction over 24 candidates gives at most 48/72 to the opener and 24/72 to the second player. Those bounds add to one, so the strategy is optimal under independent uniform secrets, private replies and no outside signals. An offline variation with simultaneous private rounds and half credit for tied finishes gives both 50%.

**A market can run out of uncertainty.** In the earlier Ticker without warrants, choose independently and uniformly through day three. Against that strategy every selection has the same margin distribution. Once the cycle is visible, choosing the firm worth nine maximizes the daily margin against every rival choice. The two policies therefore guarantee half the expected match points against any response. Their exact draw frequency is 744/5,832. A fixed, predictable selection in the first three days can be exploited by copying it after taking a lead.

**Count betrayals in The Covenant.** Every extra betrayal relative to the rival adds five to the final margin across all 4,096 realized paths. A late betrayal and an early one change the score by the same amount. Timing matters only if it changes later actions or consequences outside this match.

## Reproduction

Run `node scripts/table-values.js` for the independent arithmetic and `node --test tests/table-values.test.js` for the regression checks. See [Lantern Hunt](LANTERN.md), [The Last Fence](FENCE.md), [Thread of Gold](BALANCE.md) and [practice opponents](BOTS.md) for separate derivations. Stopping scores count a win as one, a tie as half and a loss as zero. The Last Draw, Crosswind and The Well use the shipped backward-induction values. Twenty One uses exact integer arithmetic with independent draws.

The [original intervention results](checks/opening-study.ndjson) hold 11,175 synthetic matches, 204,603 actions and 30,720 checks of the other seat’s view while a commitment was pending. This checks the rules projection. Timing and network delivery are separate questions. The dealer and each policy draw from separate keyed streams. Both continuations consume the original policy decision before substituting the alternative. Each comparison verifies the same preceding actions. Undo, reset, back and shuffle are excluded as interventions.

Run `node scripts/opening-study.js --game=goats --trial=0` to inspect one synthetic history and the two changed continuations. For an exact repeat of the archive, run the same study script against the original source. Later policy changes can legitimately alter the outcome.

```sh
folder=$(mktemp -d)
git archive 7fe15bf server 'public/*.js' package.json scripts/bot-tools.js | tar xf - -C "$folder"
cp scripts/opening-study.js "$folder/scripts/"
node "$folder/scripts/opening-study.js" > "$folder/observed.ndjson"
cmp "$folder/observed.ndjson" docs/checks/opening-study.ndjson
```
