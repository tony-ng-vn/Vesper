# Practice opponents and decision review

[The Ticker](TICKER.md) now uses a finite nine-day match policy. Earlier result tables describe the hidden-price game.

Choose **Relaxed** to learn a table, **House** for the regular residents or **Expert** to practise under pressure. Every seat uses the same rules, available moves and scoring. A stronger opponent can still lose a match or make a mistake. These scores measure synthetic practice matches.

| Setting | How it plays |
| --- | --- |
| Relaxed | On ordinary competitive decisions, a 40% chance of exploring a legal alternative. Recall is shorter in Veiled Five. On five-question tables the target accuracy is 43%. |
| House | Looks for wins, remembers public reveals, ranks hands and commits to mixed bids. Residents differ slightly in how they bank, bluff and forgive a betrayal. The question target is 72%. |
| Expert | Uses deeper search on selected boards, a two-player opening book for Crown & Ash, budget-aware auctions and precomputed stopping decisions. The question target is 92%. |
| Cooperative tables | The partner always tries to help. Difficulty does not intentionally introduce random mistakes into joint solutions. |

The question targets are probabilities per question. The solver derives an answer from the visible prompt, then occasionally picks a distractor. The five questions in an individual match can yield any result. Some games have the same tactical answers at House and Expert, especially when a single hand ranking is decisive.

## What to watch for

- **Loadstone.** At limit 11 a 6 scores six against either 1 or 7. The two resulting hands have [different prospects](LOADSTONE.md). Expert now weighs the whole match when deciding whether to spend that six.
- **Crown & Ash.** A low card can win ash or let a rival spend a high card on a small crown. Check the remaining prizes before committing. In a group, only a tie for the winning rank burns the prize. Residents estimate other hands from revealed ranks and vary their allocations independently.
- **High Ground.** A stone can stay vulnerable even if it fills a gap. A third layer locks the square. A strong reply may cover the base of a threat instead of extending a new line.
- **Borrowed Time.** Losing a bell still costs the bid. An opponent with three seconds left cannot beat a bid of four. Consider how many bids you can still afford after the next reveal.
- **Guild Marks.** Both sides pay, and a tied square is gone for good. Count how many lines a tile completes or breaks. Reserve one more coin than the rival for a decisive final square.
- **The Masquerade.** A resident Keeper announces a seal before anyone commits. The claim can be false. Humans speak for themselves. The bot can remember a pattern in revealed guesses, and never reads chat.
- **The Well, The Last Draw and Crosswind.** There is a difference between building a safe lead and needing to catch up on the last turn. A small chance of a winning draw can be worth taking if banking would lose for certain.

In a finished review, the explanation comes from your own decision record. Board tips identify concrete threats, covers or immediate scores. [The Rolling Die](ROLLING.md) compares both directions against every possible reply. An older solo course still shows the best attainable remaining path. Card and dice comparisons use the same scoring functions as the engine. Risk tips show the odds from the cards or stones exposed at the time. Some positions deliberately have no tip. A pending seal without a resolved result cannot be reviewed as a scored decision. A suggested alternative does not predict the rest of the match.

## Information boundaries

`server/engine.js` validates actions and supplies `server/bots.js` with the active seat's `view`. Opponent hands, deck order, secret targets, answer keys and pending rival moves stay outside the policy. The actor's own sealed action and label survive a save. Other seats see neither field of that commitment.

The compact `s.recalled` array holds selected public reveals. Simultaneous games append only after every seat commits. Over / Under remembers used cards without storing guesses. The Covenant passes the previous resolved pair of actions. Veiled Five remembers who placed a stone. Meridian stores a tile value while it is still visible. Older matches without this memory use a shorter observed history. No resident carries information from one guest's match to another.

A policy returns an action ID. The engine checks it against that seat's legal list and retains a legal fallback. Tests call the policy directly so that fallback cannot conceal missing handlers. A new mechanic should implement its decision in `server/bots-duels.js`, `server/bots-boards.js` or `server/bots-puzzles.js`. Reuse the visible data supplied by the rule. If a new public fact needs to be remembered, add a narrow projection to `recall` and test a change to hidden state with a fixed seed.

The coaching entry point is `coach(record, event, moveIndex)` in `public/coach.js`. It computes one plain-text hint for the participant's own resolved event. History-dependent tips use only earlier events. Crown & Ash and the existing visual puzzles retain their specialised review tools.

## Offline policies

No training job reads guest records, even when guests have chosen to contribute their play. These generated data files use synthetic play and the published rules. No network request, external model service or runtime training is needed.

| File | Construction | Scope |
| --- | --- | --- |
| `server/loadstone-book.js` | Backward induction over seven simultaneous choices and six public limits | 12,002 continuation values cover the longer positions and two-weight endings. [Check all 411,822 decisions](LOADSTONE.md#how-to-check-the-calculation) against a best response. |
| `server/bots-crown.js` | Two-player regret matching with 144 root updates, weighted averaging and cached continuation values | All 720 prize rails and 35,280 second-turn positions. Opening weights use four decimal places and replies use relative bytes. |
| `server/bots-bells.js` | Backward induction with 192 regret updates per simultaneous decision | 13,671 combinations of remaining bells, score margins and both budgets. The generator checks all 441 possible first-round bids against the live game. |
| `server/bots-tempo.js` | Constrained optimization of each bid distribution against paced spending, with a floor against every counterbid | Expert’s 13,671 Borrowed Time positions, derived from the defensive `bots-bells.js` policy. |
| `server/bots-stopping.js` | Backward induction over public draw probabilities, maximizing wins minus losses | 1,053,414 decisions across three games, one bit per indexed choice. Equal values favour banking. |

Regret matching alternates the two players' strategy updates. The gap between best replies bounds the value of each local payoff matrix before weight rounding. Mean gaps were 0.003884 for the Crown opening, 0.007512 for the second turn and 0.000596 for Borrowed Time. The corresponding worst gaps were 0.010351, 0.045768 and 0.015044. These are local solver diagnostics in each game's utility units. They do not bound the chance of losing a match. Crown optimizes expected point margin early, then gives winning the match extra weight in the last four prizes. Its group strategy uses estimated rank distributions and a seven-bit hand allocation search. The group policy is heuristic.

The stopping tables account for the number of remaining turns, both scores or their difference, and the exposed hand. The Last Draw uses the set of revealed number cards. Crosswind includes the immediate win at 30. The Well includes the rising risk of a void on each draw. They assume fair random draws and rational replies. They do not model how a particular human typically plays.

## Reproduce

Run from the project root with the shipped tables present. The checks below used Node 24.22.3. Exact-byte comparisons include the local zlib output. A different compression library may produce different bytes.

```sh
node --test --test-concurrency=1 tests/bots*.test.js
node scripts/loadstone-book.js
node scripts/bots-train.js --verify
node scripts/bots-tempo.js --verify
node scripts/bots-crown.js --verify
node scripts/bots-stopping.js --verify
node scripts/bots-benchmark.js --skill=expert --vs=house --seed=77321 --pairs=36 --output=/tmp/vesper-skills.json
node scripts/bots-benchmark.js --skill=expert --vs=relaxed --games=crown,stack,bells --seed=77321 --pairs=32
```

Omit `--verify` on a generator to rebuild that file. Regenerate `bots-bells.js` before `bots-tempo.js` whenever the base bidding policy changes. Do this offline after a relevant rule change. To compare a previous version, supply a trusted Vesper 2.3 source directory containing its own `server/games.js`. The benchmark imports JavaScript from this path. One seat plays the previous decision policy, with both seats following the current rules.

```sh
node scripts/bots-benchmark.js --skill=expert --vs=legacy --source=/path/to/vesper-2.3 --seed=77321 --pairs=80
```

For a paired comparison, run the following benchmark once before and once after a change. Retain the first JSON as `/tmp/vesper-before.json` and write the second to `/tmp/vesper-after.json`. Use the same opponent, rules and seed both times. The optional paired field records only aggregate synthetic outcomes for each pair of games.

```sh
node scripts/bots-benchmark.js --skill=expert --vs=house --games=stairs,bells,bingo --seed=617069 --pairs=1024 --paired=1 --output=/tmp/vesper-after.json
node scripts/bots-compare.js /tmp/vesper-before.json /tmp/vesper-after.json
```

The policy tests exercise all 61 games, three difficulty settings, recovery of sealed choices, hidden-state substitutions, 1,200 visible quiz questions, stacked threats, eight-seat play, generated model coverage and final-turn stopping states. Coaching tests replay private records, check several known answers, and verify that later moves do not change a hint.

## Auction follow-up

In the first 2.4 pass, Expert scored below 50% against 2.3 in three games on seed `77321`. The figures here are the original measurements before the auction changes. The final release figures follow the independent checks.

| Policy | Opponent | Pairs per game | Matches | Wins | Draws | Losses | Score |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Expert | 2.3 | 80 | 8,160 | 6,046 | 814 | 1,300 | 79.08% |
| House | 2.3 | 32 | 3,264 | 2,046 | 434 | 784 | 69.33% |
| Expert | House | 36 | 3,672 | 1,953 | 822 | 897 | 64.38% |
| House | Relaxed | 32 | 3,264 | 2,357 | 336 | 571 | 77.36% |
| Expert | Relaxed | 32 | 3,264 | 2,615 | 214 | 435 | 83.39% |

**The Procession.** A uniformly random rival assigns the eight ranks to your cards in a uniformly random permutation. At every step your chosen card receives one of the remaining rival ranks with equal probability. This stays true even if your next card depends on all earlier reveals. Every pairing has a reversed pairing with the opposite score. The test takes the payoff of each of the 64 rank pairs from the live game and enumerates all 40,320 pairings for both a fixed order and an adaptive order. Each yields 17,207 wins, 17,207 losses and 5,906 draws, exactly 50% when draws count half.

An alternative policy forecast aggressive play and searched the remaining score distributions. At seed `617069` it scored 49.66% against 2.3 and 50.02% against House, compared with the original 50.66% and 50.98%. Neither comparison established a gain. That release kept the existing rank policy. Its 46.25% against 2.3 on the shorter seed `77321` run is compatible with ordinary sampling variation.

A [new comparison of all 40,320 orders](PROCESSION.md) finds a way to set a trap with 8, 7, 6, 3. The current Procession Expert balances the expected gain from catching a streak against the cost of guessing wrong. From a fresh ordinary game it protects 48% of match points against a best response.

**Borrowed Time.** Expert now models a guest who spreads time roughly evenly over the bells left. A small linear program chooses a mixed bid that improves expected results against that forecast while limiting how much an adversarial reply can cost. Every bid through the rival’s full balance is included. The server samples the resulting table directly. The policy has a tradeoff. Against a perfect counter that knows the policy but cannot see the sampled bid, the opening expected score falls from 49.47% for the defensive table to 42.01% for the calibrated table. A separate test computes the best counter from the final byte weights over all reachable replies. This bound is specific to a fresh match, independent random draws and the current rules.

**Guild Marks.** The old budget ratio could credit one remaining coin with all future tiles once a rival ran out. Expert now bounds the number of affordable claims, estimates likely ties, accounts for discarded squares and counts crossing lines. On the last two auctions the policy evaluates all combinations of wins, ties and losses. With three tiles left and both sides funded it also averages both possible hidden orders when the two bid ranges have at most 80 combinations. Larger positions and incomplete save histories use the cheaper line estimate. The opponent never receives the hidden tile order.

A separate test starts with one coin against zero, two squares left and a 2–4 deficit. Buying the first square scores only one point and loses. An unopposed bid can wait for a line, winning 7–4. With no opposing funds, Expert compares every affordable subset of the remaining tiles. The order can no longer change which subset is attainable. A fresh comparison of just this correction at seed `509927` yielded two extra wins against 2.3 and one against House in 4,096 matches each. The aggregate differences were too small to distinguish from noise. The legal fixture demonstrates why the move matters.

### Independent comparisons

Development used seed `223044`. Seed `617069` checked the candidate on new deals. Seed `989647` repeated the comparison. The table uses the release build including the separate unopposed-bid correction. Each row covers 1,024 paired scenarios, 2,048 matches per policy version. The same scenario’s two seat assignments count as one sample. The intervals use the mean paired change plus or minus 1.96 standard errors. They describe the sampled synthetic comparisons, without adjustment for multiple comparisons.

| Seed | Game | Rival | Before | Final | Change in percentage points | Approx. 95% interval |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 617069 | Borrowed Time | 2.3 | 54.69% | 59.84% | +5.15 | +3.64 to +6.66 |
| 617069 | Borrowed Time | House | 50.93% | 53.78% | +2.86 | +1.34 to +4.37 |
| 617069 | Guild Marks | 2.3 | 55.83% | 70.24% | +14.40 | +12.06 to +16.74 |
| 617069 | Guild Marks | House | 50.00% | 72.53% | +22.53 | +20.84 to +24.22 |
| 989647 | Borrowed Time | 2.3 | 55.18% | 60.11% | +4.93 | +3.41 to +6.46 |
| 989647 | Borrowed Time | House | 50.68% | 55.35% | +4.66 | +3.15 to +6.17 |
| 989647 | Guild Marks | 2.3 | 55.93% | 70.21% | +14.28 | +11.91 to +16.66 |
| 989647 | Guild Marks | House | 50.00% | 71.04% | +21.04 | +19.34 to +22.75 |

## Final seeded comparison

On 12 December 2026, 21,624 synthetic matches covered all 51 competitive tables. Each comparison uses the same number of matches per table. Solo and cooperative games are tested separately. Each pair begins with the same seed and switches sides. The deal and two policies have separate random streams. Later draws can diverge if one side ends a turn earlier. The two simulated seats use Mara and Silas. The comparison uses seed `77321`. Wins count one, draws count half and losses count zero.

| Policy | Opponent | Pairs per game | Matches | Wins | Draws | Losses | Score |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Expert | 2.3 | 80 | 8,160 | 6,103 | 813 | 1,244 | 79.77% |
| House | 2.3 | 32 | 3,264 | 2,046 | 434 | 784 | 69.33% |
| Expert | House | 36 | 3,672 | 1,967 | 832 | 873 | 64.90% |
| House | Relaxed | 32 | 3,264 | 2,357 | 336 | 571 | 77.36% |
| Expert | Relaxed | 32 | 3,264 | 2,621 | 217 | 426 | 83.62% |

Expert won 154 of 160 Crown & Ash matches against the previous opponent, drew three and lost three. It scored 73.61% against House on the same table. In the full rerun only Expert’s Borrowed Time and Guild Marks outcomes changed. A separate 12,000-match comparison against House focused on the three new stopping tables and returned 6,501 wins, 183 draws and 5,316 losses. That run used `--games=draw,race,risk --pairs=2000 --seed=787` and is excluded from the table above.

For Expert against 2.3, the final benchmark measured 71,192 move selections on the shared cloud CPU. The mean was 0.105 ms, median 0.007 ms, 95th percentile 0.456 ms and 99th percentile 1.456 ms. The longest sample, 83.091 ms, was also the slowest across all five final comparisons. During the first pass the corresponding 95th percentile was 0.639 ms and a different comparison saw one sample of 152.369 ms. Host contention varied substantially. Timing includes pauses from competing work and excludes building the view, network traffic, rendering and the deliberate wait before a resident plays. These figures do not establish a speedup or guarantee a latency bound.

### Results by game

The Afterimage row measures the earlier high-only rules. See [the revised table and matchup results](AFTERIMAGE.md) for current play.

The first named policy receives the score in each column. Small samples make close differences uncertain. In particular, scores near 50% can reflect balanced play, common draws, different seat advantages or chance.

| Game | Expert vs 2.3 | House vs 2.3 | Expert vs House | House vs Relaxed | Expert vs Relaxed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Afterimage | 90.0% | 66.4% | 81.2% | 86.7% | 99.2% |
| Anagram Hall | 87.2% | 57.8% | 84.0% | 89.1% | 99.2% |
| Bagh-Chal | 90.0% | 89.8% | 47.2% | 75.0% | 76.6% |
| Borrowed Time | 57.5% | 57.8% | 53.5% | 76.6% | 78.9% |
| Brass Balance | 85.0% | 50.8% | 81.2% | 81.2% | 96.1% |
| Cloister Garden | 82.8% | 78.1% | 72.2% | 96.1% | 95.3% |
| Crosswind | 65.6% | 64.1% | 69.4% | 64.1% | 73.4% |
| Crown & Ash | 97.2% | 89.1% | 73.6% | 80.5% | 85.2% |
| False Witness | 90.3% | 93.0% | 50.0% | 73.4% | 73.4% |
| Gold Standard | 78.8% | 71.9% | 50.0% | 71.1% | 71.1% |
| Golden Mean | 98.8% | 93.8% | 64.6% | 97.7% | 100.0% |
| Gomoku | 99.4% | 98.4% | 50.0% | 100.0% | 100.0% |
| Guild Marks | 73.1% | 41.4% | 65.3% | 87.5% | 97.7% |
| High Ground | 100.0% | 59.4% | 100.0% | 64.1% | 100.0% |
| Keystone | 84.1% | 59.4% | 78.5% | 80.5% | 95.3% |
| Lantern Hunt | 56.2% | 50.0% | 54.2% | 71.9% | 64.1% |
| Liar’s Dice | 86.9% | 85.9% | 45.8% | 90.6% | 90.6% |
| Loadstone | 78.1% | 85.9% | 49.3% | 60.9% | 59.4% |
| Looking Glass | 84.1% | 62.5% | 75.7% | 83.6% | 97.7% |
| Lost Portraits | 85.6% | 59.4% | 79.2% | 84.4% | 98.4% |
| Meridian | 98.8% | 100.0% | 68.1% | 84.4% | 90.6% |
| Nine Men’s Morris | 100.0% | 100.0% | 53.5% | 96.9% | 93.8% |
| Opal Exchange | 75.6% | 72.7% | 50.0% | 92.2% | 92.2% |
| Order of Nine | 86.6% | 59.4% | 82.6% | 82.8% | 97.7% |
| Over / Under | 100.0% | 100.0% | 50.0% | 94.5% | 94.5% |
| Pilgrim’s Path | 86.9% | 72.7% | 71.5% | 73.4% | 82.0% |
| Ramparts | 62.2% | 65.6% | 50.0% | 93.0% | 88.3% |
| Silent Auction | 80.9% | 79.7% | 72.2% | 77.3% | 81.2% |
| Sum of Stars | 86.9% | 46.9% | 85.4% | 75.8% | 97.7% |
| The Census | 86.2% | 59.4% | 77.8% | 79.7% | 96.1% |
| The Covenant | 76.6% | 33.6% | 100.0% | 27.3% | 64.1% |
| The Embassy | 87.5% | 59.4% | 81.9% | 84.4% | 95.3% |
| The Granary | 99.1% | 96.1% | 59.7% | 82.0% | 82.0% |
| The Impostor | 82.8% | 61.7% | 74.3% | 82.0% | 99.2% |
| The Last Draw | 59.4% | 51.6% | 59.7% | 57.8% | 68.8% |
| The Last Fence | 96.9% | 98.4% | 73.6% | 87.5% | 96.9% |
| The Ledger | 92.5% | 84.4% | 56.2% | 81.2% | 88.3% |
| The Masquerade | 53.4% | 59.4% | 50.0% | 46.9% | 46.9% |
| The Oracle | 71.2% | 70.3% | 50.0% | 65.6% | 65.6% |
| The Procession | 46.2% | 49.2% | 50.0% | 60.2% | 52.3% |
| The Quarry | 83.8% | 56.2% | 77.8% | 81.2% | 96.9% |
| The Rolling Die | 100.0% | 100.0% | 50.0% | 71.1% | 71.1% |
| The Spire | 82.5% | 59.4% | 77.8% | 86.7% | 97.7% |
| The Ticker | 75.6% | 78.9% | 50.0% | 89.1% | 89.1% |
| The Well | 50.6% | 50.8% | 50.7% | 56.2% | 50.8% |
| Thread of Gold | 64.4% | 67.2% | 50.0% | 51.6% | 51.6% |
| Three of a Kind | 50.0% | 50.0% | 50.0% | 71.9% | 71.9% |
| Twenty One | 58.4% | 63.3% | 50.0% | 65.6% | 65.6% |
| Twins | 50.0% | 39.1% | 61.8% | 77.3% | 90.6% |
| Veiled Five | 98.1% | 82.8% | 100.0% | 100.0% | 100.0% |
| Velvet River | 54.7% | 53.1% | 50.0% | 54.7% | 54.7% |
