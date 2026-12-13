# Gold Standard

Gold Standard is the two-seat, six-sale auction in the Observatory in Season 3, The Reliquary. It also appears in the first and third cuts of the third Twelve edition. The higher qualifier advances on a tied elimination match. Practice games can draw.

## What the old auction rewarded

Keeping all twelve coins is beatable. Offer one coin on the first lot of each color and zero thereafter against a permanent passer. Even three lots of five give you 19 points to their 12. The problem was deeper. Two careful opponents could throw out every lot together and neither could unilaterally secure a better expected result.

For a neutral table, give wins value 1, losses −1 and draws 0. Begin any sale with equal holdings and purses. Under the old rule, winning at price k gives continuation value V(k), independent of the smaller losing bid. Choose the largest legal k above zero with V(k) positive, or zero if there is none. A lower bid gives you V(k). A higher bid makes the rival buy at a price j for which V(j) is nonpositive. Your value is at least zero by symmetry. An equal bid discards the lot, leaves equal holdings and purses, and admits the same argument at the next sale. Equal terminal scores draw. This constructs a pure equilibrium with **six discards**. It does not predict every human response or extend to a seat that must win an elimination round.

## The new decision

With 12 coins, secretly bid 0–4 on each public lot. Each color appears twice. Lots contain four, six or eight units.

- High takes the whole lot and pays the gap. On 3 against 2, buy four red for one coin.
- On equal offers, each buys half at their bid. On 2 against 2, take three blue each from a lot of six and each pay two coins.
- After six sales, add your coins to twice your smallest color total. Even an empty purse can bid zero, including on a split.

Your own bid no longer names a fixed price for beating every smaller bid. Every unit goes into a collection. A rival can match an offer to fill a gap, but an expensive match limits both later offers. The last lot can be worth less than a coin. A player one point ahead with no way for either side to complete a set should bid zero.

An in-progress table without the new split-lot marker keeps its original full-price and discard rules. Scores and past records remain untouched. A completed fresh record lets its owner test a different bid against the most costly reply. The rehearsal uses the public lots, original balances, owner's collection and draw privilege before the move. No later reveal enters the calculation.

## How the challenger decides

Only the owner's collection is needed. All past lots were fully allocated, so subtracting it from the published totals gives the other collection. A sale has at most 25 bid pairs but only four outright prices per side and at most five splits. Identical states share continuation values within the solve.

For neutral games a draw is worth half a win. A draw in a cut counts fully for the higher qualifier and zero for the lower. Starting at the last sale, assign each price its expected match result under best later play. A matrix game with one row per legal offer and one column per legal reply finds a protective mixture. A higher purse always permits the same moves with at least as many final coins. This bounds outright-win values monotonically by the winning gap. One over the rival's ceiling is sufficient to buy against every legal reply. More expensive offers still have a value in a review of the player's actual move.

A 5 × 5 maximum matrix fits a 6 × 6 simplex tableau with objective and right-hand side. Add two to the utilities for the positive-payoff linear program. Pure strategy bounds allow many subgames to skip the pivot loop. The endgame cache stores values by bid limits and final score thresholds, never by player identity. This solves a finite game numerically, with floating-point tolerances.

There are 90 legal color orders, 729 size sequences and six equivalent renamings. For each of the resulting 10,935 distinct openings solve both the neutral and one cut orientation. Negate and transpose the cut matrix for the other seat. Round the protection weights to 255 parts, searching among adjacent roundings for the best worst reply. Four stored weights reconstruct the fifth. Only the server loads the packed table. The rehearsal solver loads on request.

After the opening, Expert computes the remaining tree. After two or more identical public opposing bids, it may put more weight on a response to that pattern. Against a changed bid, this adjustment can cost up to 2.5 percentage points after two repetitions and 6 after more at that decision, assuming best later play. It never risks a guaranteed win. These are per-decision limits, not a claim of exact optimality for the full deployed bot. House looks ahead one additional sale. On the last sale all three levels protect a guaranteed win, including when a rival has repeatedly passed.

## Matched rule experiment

Run `node scripts/gold-screen.js --count=160 --seed=86455`. These are eight experiments on the same 160 public deals and independent seat streams. All candidates use the same four, six or eight units and a two-sale forecast. The first row is a pricing control, not the historical dealer, which offered five through nine units. “Set” means at least one player acquired all colors. “Empty” means at least one purse was empty before the last lot. Different transcripts count sequences of bid pairs without using lot identities.

| Law tested | Draws | All six bids tied | Set | Empty | Different transcripts | Total coins spent per match |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pay the full winning bid | 155 | 154 | 2 | 0 | 47 | 0.27 |
| Full, plus two points per purchase | 147 | 23 | 0 | 0 | 150 | 3.84 |
| Pay one above the other offer | 157 | 155 | 0 | 0 | 45 | 0.20 |
| Both pay, ties discard | 52 | 38 | 24 | 3 | 137 | 12.89 |
| Pay the gap, ties discard | 59 | 41 | 25 | 0 | 134 | 5.23 |
| Gap, ties discard, plus two per purchase | 27 | 0 | 6 | 0 | 160 | 7.58 |
| Gap, ties share free | 20 | 7 | 154 | 1 | 160 | 6.88 |
| Gap, tied bidders each pay and share | 33 | 10 | 151 | 8 | 160 | 17.41 |

The forecast gave the free split fewer draws and more sets. It also removed much of the tension around a limited budget. With transfers driven by the gap alone, the average purse still held nearly nine of twelve coins after all six sales. Charging matched bids makes holding back valuable again while preserving most set building. There is a real risk of emptying a purse too early. The zero bid always remains legal.

## Complete game tree

Run `node scripts/gold-census.js --verify` on Node 24 to recompute and compare the opening table. Use `--first=10510 --count=1` to inspect the largest observed rounding cost. To regenerate the table run `node scripts/gold-census.js --write`. A complete run checks 10,935 color classes and 32,805 opening distributions. It tests the neutral seat against each pure reply, then checks both bounds of the elimination game by solving the negated transpose.

| Role | Protected match share | Deterministic openings | Mean rounding loss in percentage points | Worst loss in percentage points |
| --- | ---: | ---: | ---: | ---: |
| Practice | 50.000% | 114 | 0.0410 | 0.1242 |
| Draw advances you | 56.799% | 71 | 0.0418 | 0.1281 |
| Must win | 43.201% | 70 | 0.0414 | 0.1211 |

With equal probabilities for each legal deal, the higher qualifier's chance of advancing under best play ranged from 53.950% to 60.616% by deal, with a 56.827% median. These values are numerical estimates for best play from the opening. The rounding losses compare only the first bid while assuming best subsequent play. The table occupies about 134 KiB of server source. It adds no browser download.

Run `node scripts/gold-time.js` to compare full opening solves and packed price selection on the same 96 deals and seat assignments. Across three alternating passes on the shared Linux host, the median per-offer CPU time was 4,095.4 µs for solving and 0.307 µs for lookup. These times are for the isolated pricing operation. The direct path makes one choice per case and lookup timings are normalized over 1,000 repeated calls per case. The table approximates the full precision strategy as quantified above. The direct solver remains available for reviewing every counterbid, including ones absent from the bot's strategy.

## Live dealer

These tests use the same player names and alternate physical seat and seal order. An independent seeded stream for each decision maker prevents changes in one player's sampling from altering the other's random sequence. For the old controls copy `scripts/gold-trials.js` to the same directory in revision `2475d67`. Reuse the same seed. Lot sizes changed with the rules, so the matched streams do not imply identical values on the old and new rails.

```sh
node scripts/gold-trials.js --profiles=expert --against=expert --seed=294603 --count=1000
node scripts/gold-trials.js --profiles=house --against=house --seed=294603 --count=1000
node scripts/gold-trials.js --profiles=relaxed --against=relaxed --seed=294603 --count=1000
node scripts/gold-trials.js --profiles=expert --against=expert --cut=1 --seed=845199 --count=1000
node scripts/gold-trials.js --profiles=expert --against=house,pass,token,two,three,ceiling,save,spread,finish,defend,mirror,random --cut=both --seed=958271 --count=256
```

| 1,000 games | Draws | Six tied offers | At least one set | Distinct transcripts | Lead changed on last sale | Empty before last sale |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old Expert | 963 | 952 | 7 | 88 | 10 | 0 |
| New Expert | 138 | 21 | 947 | 998 | 238 | 36 |
| Expert cuts | 66 | 2 | 948 | 995 | 248 | 22 |
| Old House | 977 | 972 | 4 | 84 | 4 | 0 |
| New House | 191 | 48 | 966 | 996 | 214 | 66 |
| New Relaxed | 96 | 5 | 931 | 1,000 | 221 | 43 |

In cuts, 576 higher qualifiers advanced, including 66 draws. In the 1,000 new neutral Expert games, the average purse ended with 4.51 coins. Five matches reached the last sale with both purses empty, forcing a free split. This also happened in 12 House matches and one Relaxed match. A lead change counts only a strict deficit after five sales that became a strict win. These measures track decisions and variety. They cannot establish whether a person enjoyed a match.

A complete Expert mirror run went from 12.226 to 4.675 CPU seconds. Median opening call time including the bot view went from 1,310.8 to 9.3 µs. The first House revision regressed from 2.175 to 2.971 CPU seconds. It used iterative regret matching inside the expanded auction forecast. Reusing the bounded matrix solver for that two-sale forecast reduced this run to 0.489 CPU seconds. A second check used three sets of 500 House games per build with seeds 442516, 450035 and 457554. Median CPU times per set were 691, 943 and 250 ms respectively. The latter comparison implies a 64% reduction from the old dealer. Timings on shared hardware vary substantially.

Reviewing a sale for a second time can reuse all counterbids calculated for the first inspection. Run `node scripts/gold-time.js --count=96 --review`. Trying all five opening offers across 96 records produced 480 identical answers. Independent recalculations cost 2,462,909 CPU µs versus 442,904 CPU µs when sharing work within the same observation. The first solve can still be costly. Cold time on this host was 32.8 ms before any review reuse.

## Behavior probes

For each opponent below, Expert played 256 practice games and 256 cuts, alternating the higher qualifier. The practice column gives a win one point and a draw half. The cut column counts actual advances. These deterministic fixtures test recognizable bidding habits. They do not predict results against a human audience.

| Opponent | Practice share | Advances in cuts |
| --- | ---: | ---: |
| House | 56.25% | 156/256 |
| Always pass | 96.5% | 251/256 |
| Offer one | 87.9% | 206/256 |
| Offer two | 87.7% | 216/256 |
| Offer three | 86.3% | 232/256 |
| Offer the maximum | 86.7% | 221/256 |
| Save for the last three lots | 77.7% | 206/256 |
| Spread coins over the remaining sales | 72.3% | 191/256 |
| Buy missing colors | 78.3% | 199/256 |
| Defend the smallest color | 63.9% | 168/256 |
| Copy the previous offer | 73.2% | 187/256 |
| Random, capped by purse | 71.7% | 178/256 |

Defending the weakest color was the toughest fixed heuristic in this group. Blindly offering zero or always bidding the maximum is vulnerable. Other patterns could still exploit House predictions or the Expert habit response. The fixtures are tests of these specific policies.

## A final-sale trap

The short forecast still risked a guaranteed win in pursuit of a larger margin. One counterexample starts with yellow four, red four, blue eight, yellow six, blue four and red six. Your first five offers are 0, 1, 3, 0, 3 against 4, 0, 1, 4, 4. Before the final red six you have nine coins against three. Offering four secures the lot even if the rival switches strategy. Every smaller bid permits at least a draw for the other side.

Run `node scripts/gold-assurance.js`. It generates 2,500 five-sale histories against each of random bids, repeated zeros and repeated ones, beginning at seed 10137. For each legal last offer the actual dealer plays every possible reply until it finds a counterexample or certifies a win. The check keeps only positions in which the winning offer is a real choice.

Of 7,500 histories, 1,298 had both a guaranteed win and a worse alternative. At one or more of six sampled random rolls, the first House forecast missed the guarantee in 97, 187 and 307 positions respectively. This is a count of vulnerable fixtures, not an observed human loss rate. Using the match result directly for the final sale left zero missed guarantees at any tested level. Four examples, including rivals who always offered zero or one, also run in the fast dealer tests.

The 1,000 House games with seed 294603 produced a 53.85% share for the sampled participant. Rerunning with `--seed=18257 --count=4096` gave 1,675 wins, 777 draws and 1,644 losses, a 50.38% share. These tests alternate the physical seat and cannot by themselves exclude a persistent first-seat advantage.
