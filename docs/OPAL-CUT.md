# Who advances when Opal Exchange is drawn?

## Edition III, 13 December 2026

In the play-off after day five, the first player to buy a jewel advances on equal points. If all eight lots are discarded, the higher qualifier advances. The game itself remains a draw for both players. Heat pieces, the three-game final and all other elimination duels keep their existing rules. A season already saved with the original rule keeps it, including when resumed before this play-off.

### A third Amber

The order is three Amber, three Jade and two Onyx. Noor and a visitor have paid four coins each for the first two Amber. Both now hold one Amber, one point and 14 coins. What should Noor bid for the third?

If Noor bought first, a draw will do. The solver offers six coins about 91% of the time and seven otherwise. If the visitor bought first, Noor must win outright. Now the solver offers seven about 91% of the time. The two histories give identical holdings, scores and balances. At the same random sample of 0.50 the offers are six and seven. These are the solver’s choices in a constructed position. No prediction of the visitor’s bids is required.

## What changes in play?

The [earlier comparison of five rules](OPAL.md#how-much-does-rank-decide) predicted that the higher qualifier would advance 82.15% of the time with rank protection throughout, and 55.70% with first purchase. Those are game values averaged over every legal jewel order. Real choices can differ from optimal play.

A separate check ran the actual resident policies on all 560 orders, eight pairs of games per order. Within each pair, both rules saw the same players, rail and separate random stream for each player. Each run used the real season settlement. Earlier qualification results and the other table at the cut were synthetic draws.

| Measure | Rank throughout | First purchase |
| --- | ---: | ---: |
| Higher qualifier through | 3,662 of 4,480 (81.74%) | 2,468 of 4,480 (55.09%) |
| Level on jewel points | 1,923 (42.92%) | 1,254 (27.99%) |
| Mean opening bids, higher / lower | 4.42 / 4.31 | 5.57 / 5.48 |
| First lot discarded | 2,420 (54.02%) | 2,940 (65.63%) |
| Mean lots discarded | 2.754 | 2.768 |
| All eight discarded | 0 | 74 (1.65%) |
| First buyer through, excluding empty tables | 50.94% | 50.89% |

The rule made a draw less common overall, even as more opening bids tied. The cost was 74 empty tables in this sample. On 465 tables a drawn game sent the lower qualifier through. The first buyer advanced in 2,242 of 4,406 nonempty tables. Spending too much for priority can leave too little for matching sets.

Applying first purchase to the old bids alone would switch 1,084 draws, leaving the higher qualifier on 2,578 advances or 57.54%. Applying rank protection to the new bids alone would send the higher qualifier through 2,933 times or 65.47%. Both calculations keep the scores and bids fixed. The bid distributions and the frequency of level scores also changed when the players knew the rule.

## A complete season

In another 240 pairs of complete third editions, the same eleven residents played against a simulated visitor using ordinary Expert. The visitor accepted the first offer of each type, kept the same playing policy and used no received reports. Both seasons used the same names, seats, fixture deals and separate streams for each participant.

The revised forecast for days four and five values a place in the higher half of the play-off at 0.56 and a place in the lower half at 0.44. The former estimates were 0.62 and 0.38. These numbers estimate the value of rank for a proposal before the jewel order is known. The first three heats and the play-in retained their previous rules and decisions.

The set of voluntary teams changed in 54 pairs. The set of day-five cover agreements changed in 124. Of the 480 play-offs under each rule, the higher qualifier advanced 395 times under rank and 299 times under first purchase. The numbers of empty tables were 0 and 10. On 48 draws, buying first sent the lower qualifier through.

The complete-season rate for the higher qualifier under first purchase was 62.29%. This was higher than the 55.09% in the evenly sampled order experiment. In the full seasons, the higher qualifier advanced in 263 of 419 resident-only games, 8 of 26 with a higher-ranked visitor and 28 of 35 with a lower-ranked visitor. With optimal bids on both sides, the 480 actual orders predict 267.90 advances, or 55.81%. Order frequency alone explains little of the difference. The difference also persists after removing tables with a visitor. The full-season trial uses seats selected by earlier results and has more sampling variation. When the same 480 tables [played again with fresh bid streams](OPAL-STAKES.md#replaying-the-same-play-off), higher qualifiers advanced 55.03% of the time across 3,840 replays.

The semifinal line-up changed in 174 pairs and the champion changed in 120. The visitor reached 44 and 39 semifinals respectively and won eight titles under each rule. These figures combine the change in resident decisions and the change in the rule. The sample is too small to estimate the effect on human title chances.

## How the rule reaches the players

- A new third edition marks its draw at creation. Old saves have no marker. The live programme, desk forecast and table hint use this same version.
- Only revealed offers count. Until a sale, both purses are full. On a purchase, solve the continuation with the buyer protected. On a discard, keep the same question for the next lot. The unopened table uses at most 1,192 cached combinations of public order and rank. After a sale the [ordinary Opal solver](OPAL.md#pricing-every-remaining-lot) uses the first buyer's actual priority.
- The championship reads the published bid history at settlement. A tied play-off records only the first buyer's seed or zero for no sale, alongside the existing draw. The standings and personal chronicle show who advanced. No new private reports, match handles or unrevealed bids enter the public result.

The cut experiment took 5.96 ms and 7.69 ms of thread CPU per table respectively, including setup and settlement on one shared Linux core. The 99th percentile per choice was 4.22 ms and 7.32 ms. The longest individual samples were 50.01 ms and 87.49 ms, including cold work. These are offline measurements.

## Reproduction

Use Node 24 with the resident and Opal solver revisions and the first-purchase change. The exhaustive comparison checks the opening value against an independent implementation carrying the identity of the first buyer through the game tree. It checks all 560 public orders, both ranks and each of the eight untouched suffixes. It also checks the actual mixture against all 19 legal counterbids in each position, a total of 170,240 comparisons including colour symmetries. To run just these checks, use `node scripts/opal-ties.js --verify=first`.

```sh
node scripts/opal-ties.js --verify=yes
node scripts/opal-cut.js --seed=2920001 --count=8
node scripts/twelve-league.js --mode=priority --edition=3 --seed=3015001 --count=240
node --test --test-concurrency=1 tests/opal*.test.js tests/twelve*.test.js tests/rivals.test.js
```

To check the 480 actual orders in the full-season sample independently of the residents’ choices, replay the deal stream at the seventh fixture, the play-off. The expectation assumes optimal bids on both sides, including the visitor’s.

```sh
node --input-type=module - <<'JS'
import { keyed } from './scripts/bot-tools.js'
import { firstSale } from './server/opal.js'
import { start } from './server/games.js'
let expected = 0
for (let k = 3015001; k < 3015241; k++)
  for (const j of [0, 1]) {
    Math.random = keyed(['twelve-league.2', k, 3, 'deal', 7, j])
    const { lots } = start('gems', ['A', 'B'])
    expected += (1 + firstSale(lots, 1).expected) / 2
  }
console.log(expected)
JS
```

[Counts and trace digests](checks/opal-cut.json) preserve these synthetic trials. Add `--noPriority=1` to earlier Opal league commands to replay rank throughout. The earlier `--noOpal=1` setting already restores that rule as well.
