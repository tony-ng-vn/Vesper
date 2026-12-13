# How much is the first Opal bid worth?

## Edition III, 13 December 2026

A four-coin bid that is optimal in an ordinary game can leave the higher qualifier just a **10.71%** chance to advance in a play-off. A rival who expects it can buy the first jewel for five and keep the advantage on a draw.

## Does a single uninformed bid matter?

For just the opening, substitute one of two neutral policies. **Strict** uses an optimal mixture for a draw worth zero. **Varied** uses the actual neutral book, which deliberately varies bids to reduce empty auctions. After that first bid, both players use optimal continuations for the true draw value, including after discards.

For each order, examine all 19 opposing opening bids against each of the two distributions. A best reply can use the distribution, never the sealed bid. Also test a rival using the optimal mixture it would have chosen against a fully informed player. The latter can be less punishing. For the two hypothetical heat values, give the other player the opposite value. Two residents in a real heat can value a draw differently.

Score a defeat as −1 and a victory as +1. Subtract the tested opening’s expected value from the best guarantee and divide by two. The table shows that average loss in percentage points. At the cut these are percentage points of the chance to advance. The calculation covers all 560 equally likely orders in 280 pairs related by exchanging Amber and Jade. The optimal opening itself held its value against every counterbid.

| Actual tie condition | Strict, best reply | Varied, best reply | Strict, optimal rival mix | Varied, optimal rival mix |
| --- | ---: | ---: | ---: | ---: |
| Neutral | 0.00 | 3.65 | 0.00 | 3.65 |
| Heat, −0.5 | 1.00 | 2.12 | 0.00 | 1.63 |
| Heat, +0.5 | 0.46 | 5.68 | 0.01 | 3.74 |
| Must win | 1.90 | 2.53 | 0.01 | 1.61 |
| Draw suffices | 0.92 | 5.98 | 0.04 | 3.50 |
| First purchase, lower qualifier | 10.80 | 12.34 | 5.74 | 4.82 |
| First purchase, higher qualifier | 21.78 | 19.47 | 15.03 | 14.34 |

On the order Amber, Amber, Jade, Jade, Onyx, Jade, Amber, Onyx, the strict neutral solver opens at four every time. A rival who knows that habit can bid five. Once the rival buys the first Amber for five, the player who bid four has just a 10.71% chance to advance with optimal play from then on.

Under the first-purchase rule the higher qualifier bids five about 27.70% of the time and six otherwise. The lower qualifier uses the opposite frequencies. These give 54.49% and 45.51% respectively. Repeating the neutral four would cost 43.78 percentage points to the higher qualifier and 34.80 points to the lower. Those are the largest losses found for that strict opening at each rank.

Against an optimal rival mixture, that strict neutral opening cost an average of just 0.04 points to the protected player under rank alone. The first-purchase rule raised the average cost for the higher qualifier to 15.03 points.

## Replaying the same play-off

The [first-purchase trial](OPAL-CUT.md#a-complete-season) sent the higher qualifier forward in 299 of 480 play-offs, or 62.29%. Optimal play on those orders predicts 55.81%. Could different bids change the observed advantage?

Recreate each of those 480 tables and verify every bid, both scores and the winner. Then replay it eight times, replacing only the players’ random streams. The same names, seats, visitor roles and jewel orders stay in place. The repeated bids never enter the season. The complete-season digest must match the original trial.

| Higher qualifier advances | Original play | Eight fresh plays | With optimal bids by both |
| --- | ---: | ---: | ---: |
| Two residents | 263 of 419 (62.77%) | 1,869 of 3,352 (55.76%) | 55.76% |
| Visitor ranked higher | 8 of 26 (30.77%) | 36 of 208 (17.31%) | 55.91% |
| Visitor ranked lower | 28 of 35 (80.00%) | 208 of 280 (74.29%) | 56.31% |
| All tables | 299 of 480 (62.29%) | 2,113 of 3,840 (55.03%) | 55.81% |

Across the eight runs with fresh bids the higher qualifier advanced between 248 and 276 times out of 480. The 3,840 repeats included 1,279 point draws and 55 auctions with no sale.

Most of the gap in the original trial came from the resident pairs. Their fresh bids tracked the forecast closely. The visitor using ordinary Expert advanced 36 times from the higher rank and 72 times from the lower rank in the replays. Replaying these tables samples bid variation only. It cannot tell us how often the same matchups will occur in new seasons or establish why the original stream gave so many wins to the higher qualifier.

## Do the stakes matter over a season?

The [earlier league](OPAL.md#complete-third-editions) changed the auction solver, the use of reports and the value assigned to a draw. The revised residents won titles 7.78 percentage points more often. To isolate the draw valuation, let everyone keep the revised solver, the reports they receive and the same rules for making offers to other players.

In 360 pairs of complete seasons, six residents value every Opal draw as neutral. The other six use the actual stakes. Both use the same limited variation on a neutral opening. The play-off uses the historical rule where the higher qualifier always advances on a draw. Exchange policies across the same people and play again. All entrants keep the same seats, fixture deals and personal random streams within the pair. Results can change the opponents they meet and the agreements they reach.

| Outcome per entrant | Neutral | Actual stakes | Change in percentage points, approximate 95% interval |
| --- | ---: | ---: | ---: |
| Day-three bye | 31.06% | 35.60% | +4.54 [2.96, 6.11] |
| Through the play-in | 66.37% | 66.97% | +0.60 [−1.37, 2.57] |
| Semifinalist | 31.76% | 34.91% | +3.15 [1.29, 5.00] |
| Finalist | 15.51% | 17.82% | +2.31 [0.71, 3.92] |
| Champion | 7.59% | 9.07% | +1.48 [0.29, 2.67] |

There were 4,320 entries per policy. The group using the stakes won 392 titles against 328 with neutral draws. The title advantage here was **1.48 percentage points**. This comparison includes both the opening and every later bid. It does not separate the effect of the first offer or estimate the gain under the newer first-purchase rule.

In this trial and the visitor trial below, intervals use 1.96 paired standard errors across season pairs. The outcomes are related and the intervals are descriptive.

## A visitor among eleven residents

Another 900 pairs used a simulated visitor in the nonresident seat. This visitor played ordinary Expert, accepted the first available invitation of each type and used no received reports. In the second season all eleven residents switched from the previous Opal policy to the complete revised one. This comparison used the original play-off rule throughout. The percentages follow the visitor.

| Visitor outcome | Previous field | Revised field | Change in percentage points, approximate 95% interval |
| --- | ---: | ---: | ---: |
| Day-three bye | 34.00% | 19.22% | −14.78 [−18.39, −11.16] |
| Through the play-in | 68.33% | 59.33% | −9.00 [−13.19, −4.81] |
| Semifinalist | 34.11% | 16.00% | −18.11 [−21.84, −14.38] |
| Finalist | 17.89% | 7.22% | −10.67 [−13.68, −7.65] |
| Champion | 8.22% | 3.33% | −4.89 [−7.04, −2.73] |

The visitor’s share of match points across 1,800 Opal heats per field went from 50.42% to 34.00%. The visitor took 74 and 30 titles. A human visitor could adapt or initiate an agreement. These results describe a particular fixed strategy.

## Reproduction

The [saved counts, source revisions and trace digests](checks/opal-stakes.json) identify the original inputs. The experiments used Node 24.22.3 with changes to the season policies before their integration. Later changes to other tables, especially Loadstone in the final, can change the season results. The following Bash commands recreate the two source trees from the repository root in separate temporary directories.

### Visitor league

This trial started at `e97ffd2` with the resident and Opal updates. Its league runner already used the original rank rule.

```bash
visitor=$(mktemp -d)
git archive e97ffd2 package.json server 'public/*.js' scripts/bot-tools.js | tar -x -C "$visitor"
git archive 4e9a658 server/{opening,rivals,accords,over-under,opal-book,opal,prospects,opal-policy}.js \
  public/auction.js scripts/{twelve-20261212,twelve-league}.js | tar -x -C "$visitor"
node "$visitor/scripts/twelve-league.js" --mode=visitor --only=opal --edition=3 --probe=expert --seed=2731001 --count=900
```

### Play-off replays, opening values and neutral draw control

These trials used `4cf279c` with Opal, matched report streams and the first-purchase rule. The two changes applied separately below retain that tree’s earlier dealer log. The complete-season digest in the replay trial matches the [original cut experiment](checks/opal-cut.json).

```bash
control=$(mktemp -d)
git archive 4cf279c package.json server 'public/*.js' scripts/{bot-tools,twelve-20261212}.js | tar -x -C "$control"
git archive 1072cd5 server/{rivals,accords,over-under,twelve,opal-book,opal,prospects,opal-policy}.js \
  public/{auction,programme}.js | tar -x -C "$control"
git diff 516d795^ 516d795 -- server/engine.js | patch -s -p1 -d "$control"
git diff c57a708^ c57a708 -- server/duels.js | awk '/^@@/ {++h} h!=1' | patch -s -p1 -d "$control"
sed -i "1iimport { opalBuyer } from '../public/programme.js'" "$control/server/duels.js"
cp scripts/{twelve-league,opal-opening,opal-repeat}.js "$control/scripts/"
node "$control/scripts/opal-opening.js"
node "$control/scripts/twelve-league.js" --mode=priority --edition=3 --seed=3015001 --count=240 --repeat=8
node "$control/scripts/twelve-league.js" --mode=mixed --only=opal --edition=3 --neutral=all --noPriority=1 --seed=3130001 --count=360
node --test tests/opal-opening.test.js
```
