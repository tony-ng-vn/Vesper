# What is a draw worth at Opal Exchange?

> This study measured the original play-off rule. See [first purchase](OPAL-CUT.md) for the subsequent change in new seasons. When replaying these earlier league commands on the later code, add `--noPriority=1`.

## Championship strategy, 13 December 2026

A player can win a championship by drawing a table. The same bid can also waste a chance to reach the cut. In the third edition of the Twelve, residents now price this distinction at both Opal heats, the playoff and the last leg of a final. The existing rules, score, deal, available actions and standalone Expert remain unchanged. A table already under way without a saved draw estimate keeps its previous decision path.

Consider the order Amber, Jade, Onyx, Amber, Jade, Onyx, Amber, Jade. With the same random draw of 0.45, a resident protected by a draw opens at five. The resident who needs to win opens at four and keeps more in reserve. This is one order and one sample from the two opening distributions.

In the heat fixture in `tests/opal.test.js`, Noor has three pieces and faces a visiting player on four. With no cover, the estimate of a draw is −0.249 on a scale where a loss is −1 and a win is +1. Signing with Silas changes the estimate to −0.286. These lie on different sides of a rounding threshold. On the same rail and sample, the bid changes from four to five. Another pair signing, or any of the visitor's 19 possible hidden bids, leaves Noor's choice alone.

## Estimating the rest of the field

For each of the resident's three possible results, average over the other public fixtures using the [championship forecast](RIVALRY.md#estimating-unfinished-tables). Under that model the results of separate tables are independent. The two seats at each table have complementary results. A third-day test separately settles all 243 combinations at the other five tables. On day two a further independent result is assumed for each entrant. The two-piece shift applies only to the resident's own cover and only in a win/loss split. The estimates omit unknown contracts and possible future agreements.

Let L, D and W be the resident's expected value of qualifying and carrying pieces forward given a loss, draw and win. Put the draw on a common scale using `(2D − W − L) / (W − L)`, or zero if the results have effectively equal value. Round to the nearest half within [−1, 1]. In a cut or decisive final, the published beneficiary gets +1 and the other player gets −1. Qualification incentives can differ across the two seats in a heat. The solver protects its own estimated value against any rival response. It need not predict the opposing player's private incentive.

The only new per-seat memory is a number in the resident's existing plan. A human receives the same published standings, series score and terms of their own agreements. The raw plan is never sent to either seat.

## Pricing every remaining lot

A collection containing n stones of one colour scores n². There are at most three of any colour, so six bits store all three counts. Reconstruct the rival's collection from the visible rail and settled bids. Cache continuation values only within this solve, indexed by lot, purses and collections.

Start at the last lot. After solving all bids below i, consider adding bid i to each side. Only the winner pays, so all strictly smaller replies give the same consequence against i.

| Our action | Rival below i | Rival at i |
| --- | --- | --- |
| Earlier mixture | Earlier value | Rival buys at i |
| Bid i | Buy at i | Discard |

Every continuation is evaluated with the updated collection and balance. A larger purse can reproduce any action available to a smaller one. Thus buying for more cannot improve one's guarantee, and forcing the rival to pay more cannot reduce it. Each step needs only a two-by-two game. The same recurrence serves Silent Auction. A separate test expands both full legal action sets through four jewel sales for five draw values, every pair of balances from zero through five and every reachable continuation of the fixture. It checks both sides’ guarantees and each report-driven counterbid.

An exchanged report may describe a very different order of jewels. Once a purchase has been made, the resident may try one above the reported bid after two earlier bids recur. The price must preserve its guarantee after buying, tying and facing the cheapest winning counterbid. In the test fixture Juno bids six with no report. Evidence for six can raise that to seven. A report suggesting thirteen cannot induce an unsafe fourteen.

## The cost of avoiding a mirror

Strict neutral play drew all 640 paired games. To avoid a predictable sequence of equal bids, a neutral resident with two untouched purses varies the opening. For the highest price with a nonnegative purchase value and its two immediate neighbours, the offline calculation tries mixtures in sixteenths. It favours low collision probability with a small preference for cheaper prices. It checks all 19 rival offers and charges a tied sale the worst continuation of the next untouched suffix. The permitted shortfall shrinks after each discard and is zero for the final two lots.

Across all 560 full orders and their legal suffixes, the maximum computed shortfall was 0.119994 in signed utility, about six percentage points of expected neutral match score. This bound concerns expectation against optimal replies. Finite samples can fall below it. After a purchase or with a nonzero draw value the policy uses the unmodified guarantee.

There are 280 full orders after relabelling equivalent colours, and 593 classes including untouched suffixes with at least three lots left. Five draw values yield 2,965 stored distributions in about 49 KiB of server source. No player data enter the calculation. All 280 neutral openings mix. Exactly 132 have a single bid with draw value +0.5 or −0.5. Exactly 97 do in each elimination role.

## Table challenges

Each comparison used 320 held-out orders, both seat assignments and a separate random stream per participant. The old policy is the general Expert. Strict uses the unmodified neutral solution. Resident uses the production decision path with the indicated hypothetical draw value and empty notes. The complete-season test below obtains that value and the notes from the actual desk.

| Focal policy against rival | Wins | Draws | All eight discarded | Focal match share |
| --- | ---: | ---: | ---: | ---: |
| Old against old | 164 | 312 | 4 | 50.00% |
| Strict against strict | 0 | 640 | 8 | 50.00% |
| Resident against resident | 99 | 442 | 2 | 50.00% |
| Resident against strict | 69 | 416 | 0 | 43.28% |
| Resident against old | 299 | 270 | 0 | 67.81% |
| Resident against House | 412 | 156 | 0 | 76.56% |
| Resident against even spending | 382 | 197 | 0 | 75.08% |
| Resident against the lot’s immediate score | 599 | 41 | 0 | 96.80% |
| Resident against copying the last opposing bid | 524 | 112 | 0 | 90.63% |

A neutral draw counts as half. The new policy has a higher self-play draw rate than historical Expert. It can be punished by a strict player. Mean discards were 2.89 for the historical pair, 5.83 for the strict pair and 2.92 for the revised pair. Measured thread CPU including simulation on a shared Linux core was 2.17 ms per historical table and 7.96 ms per revised table.

Against old play the protected resident advanced 598 times out of 640. A resident who needed an outright win advanced 345 times. Against another resident, the protected party advanced 530 times.

## How much does rank decide?

Consider the edition III play-off alone. Solve each of the 560 legal orders for both seats, allowing any mix of legal prices. Amber and Jade are equivalent, so the figures average the 280 pairs of equivalent orders equally. Each rule below applies only when collections score the same. Any unresolved tie favours the higher qualifier. The alternatives are offline experiments. The game rules in this study stay unchanged.

| Tiebreak | Higher qualifier advances | Range across orders | Mean opening bid by higher qualifier | First lot discarded | All lots discarded |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rank | 82.15% | 68.69–91.14% | 4.43 | 54.52% | 0.04% |
| More Onyx | 67.24% | 59.30–77.31% | 4.30 | 66.03% | 0.46% |
| More remaining coins | 62.30% | 56.53–75.90% | 4.48 | 67.83% | 2.91% |
| First purchase | 55.70% | 51.79–62.29% | 5.57 | 66.48% | 1.67% |
| Last purchase | 55.45% | 50.92–62.58% | 3.99 | 70.21% | 1.05% |

A scoring tie cannot be separated by the number of jewels, the number of colours or the largest set. Among 600 ordered pairs of jointly feasible collections, all 48 with equal scores have identical colour counts after relabelling.

Under the current rule, optimal play favours the higher qualifier on every order. A first-purchase rule would narrow that advantage and make the identity of the beneficiary public early. The cost is more opening ties. On average 1.24 lots are discarded before the first purchase, counting an empty table as eight. This compares with 1.01 for rank and 1.75 for last purchase. Those frequencies describe the particular optimal mixtures returned by the solver. Other equivalent mixtures can give different discard rates.

## Complete third editions

In 1,200 pairs, six residents used their previous Opal policy and six used the revision. The return season swapped policies on the same names and seeds. All used the revised opening, desk and other table policies from the [resident study](RIVALRY.md). Deals were paired by fixture and every seat had a separate random stream. Within a pair, a different result can change subsequent opponents. Each policy entered 14,400 times, earning exactly 43,200 pieces in the opening heat. Intervals use 1.96 standard errors of the paired differences across seasons.

| Per entrant | Previous field | Revised field | Change in percentage points, approximate 95% interval |
| --- | ---: | ---: | ---: |
| Day three bye | 22.85% | 43.81% | +20.96 [19.92, 22.00] |
| Through the play-in stage | 60.40% | 72.94% | +12.54 [11.41, 13.67] |
| Direct semifinal berth | 11.42% | 21.91% | +10.49 [9.65, 11.32] |
| Semifinalist | 21.97% | 44.70% | +22.74 [21.70, 23.78] |
| Finalist | 11.11% | 22.22% | +11.11 [10.25, 11.97] |
| Champion | 4.44% | 12.22% | +7.78 [7.20, 8.35] |

Every resident and every original seed appeared 1,200 times per side. Titles increased with the new policy for all twelve names and all twelve seeds. The revised title counts ranged from 116 for Sable to 157 for Iona. Individual differences are descriptive. The full comparison measures the combined change in the auction solver, draw valuation and use of reports.

Revised residents took 1,760 titles and the previous group took 640. Of 15,624 head-to-head heats, the revised player won 7,764 and drew 5,634 for 67.72% of the match points. In play-offs the revised player advanced in 1,379 of 1,487 when protected and 531 of 1,117 when needing a win. In third games of the final the revised player took the title in 312 of 342 when protected and 185 of 349 when needing a win. These last groups are selected by earlier play.

When both residents used their previous policy, 48.30% of their heats were draws, with 26 of 6,588 tables empty. Between two revised residents, 58.68% were draws, with 11 of 6,588 empty. More draws can reduce the value of a cover agreement because the transfer requires a win paired with a loss.

### How often did the stakes change the first bid?

For every revised resident opening, run the same policy again, holding the order, seat, opponent, reports and random sample fixed, changing only the value of a draw to zero. The comparison includes both sides of a table when both use the revised policy. A changed opening need not change the result.

| Fixture | Value of draw | First bids | Different from neutral | Mean bid |
| --- | ---: | ---: | ---: | ---: |
| Day two | −0.5 | 5,983 | 3,055 | 4.38 |
| Day two | 0 | 8,417 | 0 | 4.25 |
| Day three | −1 | 31 | 13 | 4.32 |
| Day three | −0.5 | 7,624 | 3,857 | 4.35 |
| Day three | 0 | 3,869 | 0 | 4.22 |
| Day three | 0.5 | 2,876 | 1,347 | 4.43 |
| Play-off | −1 | 2,489 | 1,205 | 4.32 |
| Play-off | 1 | 2,859 | 1,216 | 4.43 |
| Final | −1 | 935 | 462 | 4.32 |
| Final | 1 | 928 | 398 | 4.46 |

Across both heats, 8,272 of 16,514 openings with a nonzero draw value differed from the neutral bid. Across play-offs and finals the figures were 2,421 of 5,348 and 860 of 1,863. The comparisons use the same first sample within each seat.

Simulating these 2,400 seasons used 360.7 seconds of thread CPU on a shared Linux core for 80,604 tables and 1,356,864 moves. This includes the extra opening decisions, a second desk opening for controlled comparisons, hashing and setup.

## Reproduction

Use Node 24 with `e97ffd2`, the resident study patch and this Opal patch. For the earlier resident league commands add `--noOpal=1` to replay the pre-Opal decisions. No service or private data is needed.

```sh
node scripts/opal-book.js --verify
node scripts/opal-ties.js --verify=yes
node scripts/opal-study.js --count=320 --seed=2000011
node scripts/twelve-league.js --mode=mixed --only=opal --edition=3 --seed=2521001 --count=1200
node --test --test-concurrency=1 tests/opal.test.js tests/auction*.test.js tests/rivals.test.js
```

`node scripts/opal-book.js` regenerates the price data. [Saved counts and digests](checks/opal.json) exclude live player information.
