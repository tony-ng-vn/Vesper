# The Twelve, 13 December 2026

Iona agreed to team up with Edda. They lost the team round, then Edda beat Iona 7–1. Iona still qualified sixth with 14 pieces. A cover agreement meant Juno’s win transferred two pieces to Iona. Without that transfer Iona’s 12 would have fallen below Sable’s 13. Iona then eliminated Juno in the semifinal and won the championship.

In another season, Mercer tried to sign Sable on day two. The offer failed. The next day Sable accepted. Mercer won and Sable lost. Paying the two pieces left Mercer fifth on 11, behind Iris on the seed tiebreak. Sable took a bye on 12. Without cover Mercer would have advanced on 13 and Sable would have played for survival on 10. Mercer lost the play-in. Sable took the title.

These are two synthetic replays selected for their outcomes and verified on `e97ffd2`. They can be regenerated with the two book commands below. The counterfactual changes one transfer at settlement while holding every result and other contract fixed. It establishes who would have crossed that cut. Later matches could have gone differently.

## What the residents know

Each proposal uses the same standings and pairings a guest can see. A resident knows its own earlier signatures. Before offering cover or a partnership, it estimates whether the proposed agreement also helps the recipient. Its estimate uses the public board. Only the recipient uses their actual preferences and history. Each resident gets one independent first proposal per market in shuffled order. A failed offer can mean refusal or prior commitment.

- **Cover.** Compare both split outcomes with and without the two-piece transfer. Residents decline cover when there is no possible gain in the model. The calculation counts how many opponents finish ahead, using pieces, wins and original seed in that order.
- **Partners.** Today's teammate is tomorrow's opponent. Price both fixtures together, then compare that partner with the average of the surviving field. An earlier signature can tip a close call. Each unsigned seat will still be assigned a teammate.
- **Reports.** A swap can improve the other recipient's position. The resident estimates how much a win at either table could change its own standing before agreeing. Private facts arrive only after a swap. Reports can be stale, especially after a fresh deal.

### Estimating unfinished tables

The model gives each known opponent a small form adjustment of `0.095 tanh(0.58 (wins + pieces / 6 − completed heats))`. Conditional on a decisive result, the estimated win probability is one half plus one's own adjustment minus the opponent's. Draw priors in `server/prospects.js` are rough game-specific assumptions. The public forecast starts with no outside contracts. It never reads the other inboxes.

For each unrelated fixture, count how many of its two participants would outrank us for each win, loss or draw. Convolving these distributions preserves the dependence between the two seats in a duel. On days three and five this counts all possible finishing places under the model. On day two the extra heat is independently averaged for each seat. On day four the two teammates' current results and their rematch are enumerated together. Other seats use independent marginal forecasts against average opponents. The forecast ignores interactions among those remaining teams. No hidden pairing is read.

The model gives a bye a weight of 1 and the two sides of the play-in 0.60 and 0.40, then weights the balance carried forward. For the last cut it values the first two places at 1.10 and 1, protected playoffs at 0.62 and exposed playoffs at 0.38. These estimates express the relative opportunity at each cut. Their precision as forecasts of championship wins is unknown. A seat’s appetite for risk, curiosity about reports, willingness to share and history affect its decision. There is no permanent coalition or privileged policy for playing a person.

## Two table decisions

**Crown & Ash.** In a four-player opening, the old Expert often spent six or seven immediately. Simply sorting one's seven ranks by the signed value of each prize was unusually strong. The resident now considers all remaining one-to-one allocations with a subset recurrence, estimates rival demand using damped responses, and accounts for denying a leader the prize. The reusable forecasts depend only on public prize subsets. Each opponent's remaining ranks are reconstructed from the exposed cards. With two prizes left all 16 possible orders are valued in actual championship pieces plus the sole-win tiebreak. A weakly dominated order is discarded. The earlier demand estimates are approximate.

**Over / Under.** Exposed ranks reveal nothing about a blocked prediction. Subtract a rival's exact matches from their visible score and divide by two to recover the total number of correct guesses. The resident sums the likelihood of that total under four guessing habits, including switching after repeated blocks. Those probabilities influence which way to dodge. It prefers spending zero or ten before an interior card when forced off the dealer, preserving future blocks. Predictions about the other hand use its past short-side and long-side plays. A report needs repeated support here. Neither seal nor individual hidden prediction enters the model.

## Matched tournaments

The first run on `6f91f26` used six historical and six revised residents. Two of each sat at every opening table. The return season swapped policies on exactly the same names and seeds. Deals and actor random streams are independent and paired by fixture. Later opponents can change when the standings change. The historical desk and report code is frozen in `scripts/twelve-20261212.js`. Both policies use the same rules and general Expert solvers within each run. The revised entrant plays through the production `bot` path.

A total of 2,400 pairs produced 4,800 seasons, 160,801 tables and 2,400,428 moves. Each policy had 28,800 entries with 9,600 in each edition. Intervals below use 1.96 standard errors of the paired differences across seeds. The 323.8 seconds of thread CPU include synthetic setup, an extra desk opening for controlled comparisons, play, settlement and hashing. This measures offline throughput on one shared Linux core.

| Outcome per entrant | Historical | Revised | Change in percentage points, approximate 95% interval |
| --- | ---: | ---: | ---: |
| Day three bye | 31.42% | 35.25% | +3.83 [3.22, 4.44] |
| Through the play-in stage | 65.17% | 68.17% | +3.00 [2.32, 3.68] |
| Direct semifinal berth | 14.76% | 18.57% | +3.81 [3.23, 4.38] |
| Semifinalist | 31.10% | 35.57% | +4.47 [3.75, 5.19] |
| Finalist | 15.23% | 18.11% | +2.88 [2.29, 3.47] |
| Champion | 7.60% | 9.06% | +1.46 [1.02, 1.90] |

The opening paid an average of 2.839 pieces to historical entrants and 3.161 to revised entrants. Across individual revised residents, starting with six or seven ranged from Rook's 15.5% to Edda's 95.2%. This leaves observable habits to exploit. Title rates ranged from Mara's 7.58% to Perrin's 9.96% across 2,400 entries each. The revised title rates in the three editions were 9.48%, 8.71% and 9.00%. The rule favouring a smaller seed number after tied pieces and wins still matters. In revised entries the first seed earned 37.75% byes and the last 32.75%. The paired design gives each policy every name and every seat equally often.

Per 100 revised entries, first bid refers to playing six or seven at the opening prize. An entrant can receive two reports or sign cover on multiple days. Individual differences are descriptive, with no correction for twelve simultaneous comparisons.

| Resident | High first bid | Cover | Reports | Voluntary teams | Through play-in | Semifinals | Titles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Edda | 95.2 | 64.8 | 155.6 | 31.9 | 66.8 | 33.0 | 8.3 |
| Iona | 38.4 | 65.5 | 154.2 | 30.3 | 68.6 | 36.0 | 9.3 |
| Iris | 76.4 | 62.4 | 129.4 | 31.2 | 66.7 | 34.2 | 8.4 |
| Juno | 37.1 | 73.0 | 159.2 | 33.3 | 69.2 | 38.0 | 9.7 |
| Mara | 89.6 | 66.6 | 155.8 | 33.8 | 67.8 | 34.2 | 7.6 |
| Mercer | 85.0 | 62.4 | 124.8 | 31.5 | 66.8 | 34.3 | 9.7 |
| Noor | 55.6 | 65.6 | 152.6 | 31.0 | 67.4 | 34.7 | 7.7 |
| Perrin | 18.3 | 64.3 | 158.2 | 31.1 | 69.9 | 37.3 | 10.0 |
| Rook | 15.5 | 58.2 | 143.0 | 30.1 | 68.2 | 35.7 | 9.4 |
| Sable | 23.9 | 59.5 | 143.6 | 28.8 | 68.7 | 36.4 | 9.4 |
| Silas | 23.6 | 64.0 | 154.9 | 30.4 | 69.5 | 36.5 | 9.9 |
| Sol | 35.3 | 69.8 | 156.4 | 32.0 | 68.4 | 36.6 | 9.5 |

There were 15,068 cover signatures and 9,398 voluntary teams. Of the 24,466 agreements, 1,874 repeated an earlier pairing and 14,128 crossed policy groups. Removing a single contract at a time from actual settlements put 142 revised recipients back below the day-five survival line and restored three revised payers above it. This comparison counts only signers. Earlier transfers and effects on bystanders also matter.

In 900 more pairs, only the desk decisions changed. Both sides earned precisely 32,400 opening pieces. The revised side took 3,652 byes against the historical 3,548, a gain of 0.96 percentage points [0.38, 1.55]. Its 3,663 semifinalists compared with 3,537, a gain of 1.17 points [0.17, 2.17]. The title change from 894 to 906 wins is inconclusive at +0.11 points [−0.60, 0.82]. The full improvement cannot be credited to diplomacy alone.

In a further 144 pairs on `e97ffd2`, the historical residents sent 728 of 874 partnership offers to the leader. The revised residents sent 45 of 984 there. Previous signers received 107 historical and 49 revised offers. The change distributed offers across more of the board while leaving the share signed close to 30% in each group, with 264 and 292 agreements respectively. Leaders may now be undervalued as potential teammates.

## A guest among eleven residents

In 1,050 further pairs a simulated visitor occupied the ordinary nonresident slot, sorted the opening cards, accepted the first incoming offer of each type and used ordinary Expert play without consulting received reports. The eleven residents were historical in one season and revised in the other. The guest won the opening outright 486 versus 227 times, took 456 versus 323 byes and won 88 versus 73 titles. The title difference is inconclusive at this sample size. Day-four invitations reached 199 of 754 eligible visitors versus 237 of 660. Day-two cover invitations fell from 300 to 134 of 1,050. The visitor can still approach a resident directly.

In a separate 1,500 pairs on `e97ffd2`, the same eleven revised residents faced an ordinary Expert visitor. In both seasons the visitor kept notes private. In one, the visitor chose no agreements. In the other, the visitor used Sol’s fixed preferences, the public standings and the visitor’s own desk to evaluate invitations and try at most one proposal per desk. This is a simulated strategy. A real visitor may approach further targets.

The visitor signed 750 cover agreements and 172 partnerships. Of these, 751 began as incoming invitations. Only 171 of 2,564 proactive requests succeeded. Invitations arrive after the residents have made their opening proposals. A refusal and a prior commitment give the same generic reply. The active visitor earned 519 byes versus 507, but reached 235 finals versus 255. The title difference, 126 versus 135, is inconclusive at −0.60 percentage points [−1.59, 0.39]. Automatic agreement would be hard to justify from these results.

**Paying out and winning anyway.** In pair 1400146, seat eight began with a single piece. All 412 moves across 27 matches were identical through the fifth heat. The visitor beat Iona 6–4 and, without cover, finished third on 19 pieces. Mara knocked the visitor out 16–2 and took the title. In the return, the visitor had proposed cover to Sol. Paying Sol two pieces put the visitor fourth on 17. That changed the playoff opponent to Silas. The visitor won 10–7 and eventually took the title. The policy had no knowledge of future deals or results. This illustrates a change of route through the bracket, with no evidence that intentionally aiming for fourth would work in general.

## Counterplay

Each challenge below faced 1,600 independent deals per field. The same deals and names appear on both sides. Crown results are pieces earned by the challenger. Over / Under results count a draw as half a win for the challenger.

| Challenger | Historical field | Revised field |
| --- | ---: | ---: |
| Crown, sort ranks by signed prize | 4.056 | 2.466 |
| Crown, spend the strongest card for each prize | 2.671 | 3.098 |
| Crown, random card | 2.158 | 2.069 |
| Crown, general Expert | 3.072 | 3.096 |
| Over / Under, block then play the larger side and predict the smaller | 75.47% | 39.00% |
| Over / Under, general Expert | 50.66% | 39.63% |
| Over / Under, House | 22.50% | 41.19% |

The new field remains exploitable. The aggressive Crown challenger gained ground, and the House predictor also improved. Self-play burned 3.84 prizes per opening versus 3.65 historically. The entire table finished scoreless 18 versus 15 times. A model that puts too much weight on one predictable rival can leave valuable prizes virtually uncontested.

### Can a challenger discover a better schedule?

Starting with 20 random permutations, retain the four best by opening pieces, breaking ties by outright wins. Swap two ranks to refill the population. Repeat for eight generations of 48 common deals each, then select one of the last four on 192 fresh training deals. Do this separately against each field. Neither search sees the 1,200 holdout deals.

Each digit is the card reserved for one prize in the order −4, −2, +1, +2, +3, +4, +5. The challenger follows a fixed plan while the three residents continue reacting to exposed cards. Each cell gives mean pieces and outright wins in the holdout.

| Schedule | Historical field | Revised field |
| --- | ---: | ---: |
| Ascending 1234567 | 4.078 · 567 | 2.393 · 247 |
| Trained against historical 1256347 | 4.631 · 707 | 2.797 · 247 |
| Trained against revised 2156473 | 3.369 · 237 | 3.827 · 441 |

The last challenger commits only a three to the largest prize. It spends a seven on +4 and saves a five and six for +1 and +2. Its advantage over the revised field is a reproducible weakness. A search over fixed schedules cannot establish a best response among adaptive plans.

[A second player copying 2156473](CROWN-POPULATION.md) took its average down to 1.308 pieces. The follow-up tested two adaptive challengers, found an exact cycle with fixed bystanders and measured what a single public reveal can be worth.

## Recheck after Gold Standard changed

The same 2,400 pairs on `e97ffd2` played 160,849 tables and 2,401,196 moves in 292.2 seconds of thread CPU. Results in editions one and two were unchanged. In edition three, the historical group won 762 titles and the revised group won 838 out of 9,600 entries per group.

Across all editions, 31.05% of historical entries and 35.62% of revised entries reached a semifinal. The groups won 2,216 and 2,584 titles respectively, or 7.69% and 8.97%. The paired change was +1.28 points [0.83, 1.72]. These are the same seeds replayed under revised rules and should not be counted as an independent replication. All four selected book projections also reproduced on the same policy source. The two resident books reproduced byte for byte with the new final gallery code on `eed7e16`.

## Reproduction

Use Node 24 and the named game revisions with this policy patch. After the [Opal Exchange update](OPAL.md), add `--noOpal=1` to the league commands to reproduce these earlier choices. Later rule or solver changes can alter outcomes. All data here come from synthetic entrants. `--trace=yes` prints the full synthetic decision log followed by the summary. `--book` emits exactly one participant's season book including their own desk notes and reports. The books contain no match handles. The initial three league runs and the table probes use `6f91f26`. The initiative comparison, search, partner audit and four books use `e97ffd2` with the same resident patch.

```sh
node scripts/twelve-league.js --mode=mixed --seed=817001 --count=2400
node scripts/twelve-league.js --mode=mixed --only=desk --seed=960001 --count=900
node scripts/twelve-league.js --mode=visitor --seed=903001 --count=1050
node scripts/twelve-league.js --mode=initiative --seed=1400001 --count=1500
node scripts/twelve-league.js --mode=initiative --seed=1400146 --count=1 --trace=yes
node scripts/twelve-league.js --mode=initiative --seed=1400146 --count=1 --variant=0 --book=8
node scripts/twelve-league.js --mode=initiative --seed=1400146 --count=1 --variant=1 --book=8
node scripts/twelve-probes.js --seed=1288001 --count=1600
node scripts/twelve-probes.js --search=yes --train=507001 --seed=1600001 --count=1200
node scripts/twelve-league.js --mode=mixed --only=desk --seed=1980001 --count=144
node scripts/twelve-league.js --mode=mixed --seed=817412 --count=1 --variant=1 --book=8
node scripts/twelve-league.js --mode=mixed --seed=817015 --count=1 --variant=1 --book=7
node --test --test-concurrency=1 tests/rivals.test.js tests/twelve*.test.js
```

[Counts and trace digests](checks/rivalry.json) preserve the measured runs. The projection tests hold a seat's information fixed while substituting seals, hidden predictions or another person's notebook. A separate settlement test enumerates all 81 combinations of the four last-day tables. The trials cannot measure human enjoyment or long-term learning. Resident memory is confined to a season.
