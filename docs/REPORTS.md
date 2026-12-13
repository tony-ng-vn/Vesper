# When yesterday’s six matters

Two guests in the same synthetic season traded for reports. Each learned that today’s rival had opened yesterday’s [Procession](GAMES.md#the-procession) with a six. The higher rank usually wins two points. Consecutive ranks award the lower card three. Both guests changed their opening seven to a five.

| Day three, edition I, seed 31 | Their rival opens | Score with the report | Score without it |
| --- | --- | ---: | ---: |
| Noor heard from Mara about Iris | Iris repeats six | 11–5 | 6–13 |
| Silas heard from Juno about Perrin | Perrin plays seven | 6–8 | 4–4 |

Noor took three points immediately. Her seven would have handed those three to Iris. Silas gave up two where he could have tied the opening. The scores include the rest of each match, with both players free to respond to the changed position.

## Would you bet on a repeat?

Try **The Twelve → Try a season decision → Read a report** before reading the numbers. Choose your own opening. The [reconstruction](../scripts/report-trial.js) verifies each of the eight cards at both tables. It also checks an unusual coincidence. In these two duels, forcing seven while keeping the report gives the same eight rounds as muting the report entirely.

Suppose you have an independent reason to think a rival will play either six or seven. Call the probability of six *p*. Here is what your choice adds to your lead in the **opening round alone**.

| You play | They play six | They play seven | Expected change in your lead |
| --- | ---: | ---: | ---: |
| 1–4 | −2 | −2 | −2 |
| 5 | +3 | −2 | 5p − 2 |
| 6 | 0 | +3 | 3 − 3p |
| 7 | −3 | 0 | −3p |
| 8 | +2 | −3 | 5p − 3 |

The best immediate choice changes at **five chances in eight**. Above that threshold, play five. Below it, play six. Exactly there they tie. Seeing one six yesterday tells you little about where *p* lies. The two-card assumption is a thought experiment. Both opponents could legally open with any rank.

Now try **one** as Silas. It loses the first exchange by two, just like five. Both lines reach 4–4 after four rounds. In the fifth round Silas plays three in both. After the opening one, Perrin plays four and hands Silas three points. After the opening five, Perrin plays three and nobody scores. The final three rounds cost Silas two points of margin either way. The resulting 9–8 win lifts Silas from fifth to first and skips the play-in. The 6–8 loss leaves him eleventh. The two lines differ in several plays, but the fifth reveal accounts for the entire difference in margin.

## The experiment

A full season runs to completion. At each table with exchanged reports, the test replays the same match once for each recipient. It removes that recipient’s report alone. The rival keeps any report they had. The fixture, agreements, resident styles, published stakes and initial hands stay in place. Each resident can still remember the current match.

The checker requires identical dealer draws along the paired trajectories. If a decision changes, the first difference must be the recipient’s own choice. If all decisions agree, the scores and winner must agree too. The replay never enters the standings.

Across **300 synthetic seasons** with seeds 31–330 and 100 seasons per edition, 693 of 5,214 reports changed at least one decision. Only 323 changed the recipient’s win, draw or loss. With the report, recipients scored **2,620** table points. Muting each recipient’s report in turn raised the sum to **2,622½**.

| Game | Reports | Changed play | Better | Same | Worse | Points with | Points without |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| The Procession | 1,100 | 542 | 141 | 811 | 148 | 555.5 | 553 |
| Over / Under | 604 | 0 | 0 | 604 | 0 | 301 | 301 |
| False Witness | 1,046 | 92 | 9 | 1,021 | 16 | 527 | 533.5 |
| Silent Auction | 616 | 3 | 0 | 615 | 1 | 317.5 | 318 |
| Opal Exchange | 1,158 | 34 | 0 | 1,158 | 0 | 576 | 576 |
| Guild Marks | 690 | 22 | 5 | 682 | 3 | 343 | 341 |
| **All reports** | 5,214 | 693 | 155 | 4,891 | 168 | 2,620 | 2,622.5 |

The Procession accounted for 289 of the 323 changed results. Opal Exchange had 34 changed lines of play and all 34 ended with the same recipient result. No Over / Under recipient changed a choice. Its adviser requires the rival to repeat at least two cards in exact order with at least one card that differs from the dealer. A [constructed game](../tests/twelve-streams.test.js) shows a guess changing when the conditions line up.

“Better” and “worse” compare the recipient’s win, draw or loss. A score change within a loss still counts as the same result. A reversal from loss to win counts as a single improvement. Points count a win as one and a draw as half. These local effects apply to synthetic residents using the tested policies. They cannot measure the value of a report about a person who often repeats a plan. A signed cover contract or the order of the next cut may change the value of that result. Two recipients at one table and multiple tables in the same season are correlated observations.

## Why matching the initial deal falls short

The earlier simulator gave each table its own random sequence. When a resident used a draw to decide whether to follow a tip, the dealer could lose the next number in the sequence. Even an unused tip could change which card came next.

The regression test recreates an isolated Over / Under table with the earlier report policy. It uses the day-five table stream at seed 31, edition I, sequence 6, table index 0, with Mara and Edda. It gives Mara a legal synthetic report of 3, 6, 5, 4, 7, 2. Every predicted card happens to match that round’s dealer. The adviser passes on all six opportunities. Both guests open identically in the two runs.

| Earlier table schedule | Dealer cards | Result |
| --- | --- | ---: |
| No consultation | 3, 5, 9, 5, 4, 4 | 5–6 |
| Six consultations, zero recommendations | 3, 6, 5, 4, 7, 2 | 6–6 |

That difference cannot establish the benefit of learning someone’s play history. The matched schedule gives the dealer its own sequence. A second sequence handles the seat’s ordinary policy. A third handles report consultation. Each decision is keyed by season seed, edition, stage sequence, table, round, acting seat and the number of earlier actions by that seat in the round. Extra raises cannot shift the next round’s first choice.

## Reproduce a comparison

For the full 300-season comparison, use `516d795`, the source revision that introduced this study. It uses the earlier residents and advances higher qualifiers on tied play-offs. The option `--noPriority=1` retains that tiebreak in later revisions with a first-purchase rule. Run each command in a fresh process. The replay is synthetic. Table and seat indices in the intervention examples start at zero. Action numbers start at one. In a matched replay, `deal` is a digest of the random values consumed by the dealer.

```sh
node --test tests/twelve-streams.test.js
node scripts/twelve-swarm.js --streams=matched --probe=reports --seed=31 --count=1 --replay=yes
node scripts/twelve-swarm.js --streams=matched --probe=reports --seed=31 --count=300 --winners=yes --noPriority=1 > /tmp/twelve-full.jsonl
node scripts/twelve-swarm.js --streams=matched --policy=no-study --seed=31 --count=300 --winners=yes --noPriority=1 > /tmp/twelve-muted.jsonl
node scripts/report-counts.js /tmp/twelve-full.jsonl /tmp/twelve-muted.jsonl > /tmp/reports.json
cmp /tmp/reports.json docs/checks/twelve-reports.json
node scripts/twelve-swarm.js --streams=legacy --seed=31 --count=3 --replay=yes
```

On the current code, `node scripts/report-trial.js` uses the earlier Procession decision rule to recover both published examples. To replay the underlying season add `--earlierRanks=1` to the single-season command above. The flag restores the former rank player and its adviser for offline measurements. Reports still use a separate stream in matched trials. See [how residents now use the first four ranks](PROCESSION-NOTE.md). Other games and residents can also change over time.

The default `--streams=legacy` preserves the prior scheduling convention and transcript format. Reproducing an older run also requires its original policies. `--policy=no-study` removes the evidence from **all** exchanged reports, retaining ordinary decision profiles and draw incentives. `--policy=silent` suppresses voluntary agreements as well. Either can change the field and future table assignments. These full-season comparisons answer a different question from muting one report at one table.

## When every report goes unread

In **93 of 300** paired seasons, a different champion emerged when residents ignored every exchanged report. The Procession features on days two and three of edition I. That edition accounted for 73 of the changes.

| Edition | Paired seasons | Pieces changed | Finalists changed | Champion changed |
| --- | ---: | ---: | ---: | ---: |
| I | 100 | 96 | 86 | 73 |
| II | 100 | 22 | 19 | 14 |
| III | 100 | 8 | 7 | 6 |
| **All** | 300 | 126 | 112 | 93 |

Each pairing starts with the same entrants and initial draw. “Pieces changed” means at least one final balance differed. “Finalists changed” compares the two players without regard to qualification order. A new result can change later rivals, agreements, seat assignments and which tables are reached. This measures the sensitivity of the competition to these reports. It gives no estimate of the benefit of signing a particular exchange. The [machine-readable counts](checks/twelve-reports.json) include both transcript digests.
