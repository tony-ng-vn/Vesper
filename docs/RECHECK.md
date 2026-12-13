# A turn that is private even from the scorekeeper

A guest looks at six covered cards in Afterimage and turns them over. The guest can now choose a pair. A second tap must leave the pair available. The opponent should see no change and the first tap must not spend a move or reset the clock.

[Case 27](checks/failure-20261212-27.json) failed on `7d1ab38` because the test driver expected a scored decision after every action. The dealer was right. The revised driver asserts the private transition, repeats the request, checks the opponent and deadline, then plays the scored pair.

## Two independent executions per seed

Both JSON outputs compared byte for byte in separate Node 24.22.3 processes. The results of a run appear once in each table. This is a local test of the production rules, transport handlers and movement. Guests are simulated and only some journeys involve more than one guest. Neither run represents a test of concurrent browser capacity.

| [Journeys](checks/verified-journeys.json) at `bdd12f6` | Per run |
|---|---:|
| Guest journeys / distinct rooms / games | 10,000 / 21 / 61 |
| Steps / intermediate positions checked | 1,232,630 / 3,963,042 |
| Open / closed passage checks | 5,524 / 4,476 |
| Orders consumed / returned | 6,684 / 3,316 |
| Reconnects / rematches | 1,304 / 300 |
| Matches completed / resigned / timed out | 11,405 / 67 / 66 |
| Guest / house decisions | 210,472 / 15,361 |
| Private turnovers / stale submissions rejected | 1,495 / 21,260 |
| Completed short tournaments | 100 |

The short tournaments follow the main, duel, exile and final routes. For a twelve-seat season see [The Twelve](TWELVE.md). [The original journey totals](SWARM.md) use older game rules.

## Policy results

The [paired strategy study](checks/verified-policies.json) at `7d1ab38` includes 16 games per ruleset and 24 additional Crown tables with three to eight seats. The separate `crownGroup` row accounts for these tables. The default seed covers 1,000 completed matches with 17,575 decisions, including 1,817 forced decisions. Each policy uses a legal seat view. The runner then replays the decisions.

| Policy pairing | Wins | Draws | Losses | Points per 100 with half for a draw |
|---|---:|---:|---:|---:|
| Expert against House | 60 | 16 | 26 | 66.7 |
| House against Relaxed | 70 | 14 | 18 | 75.5 |
| Expert against uniform random play | 93 | 0 | 9 | 91.2 |
| Expert against pressure play | 86 | 6 | 10 | 87.3 |

One run produced 354 distinct openings and 956 complete action traces. A typical game ended in 12 decisions, with a 95th percentile of 46 and a maximum of 268. The runner counted ten repeated board positions, nine at Bagh-Chal and one at Nine Men’s Morris. Both move-limit draws occurred at Bagh-Chal. This small mixed sample can reveal failures and recurring positions. It cannot establish a best strategy or rule out a first-seat advantage for an individual game. See the [historical balance study](BALANCE.md) for the intervention and [per-game notes](PLAYBOOK-NOTES.md) for live decisions.

## Reproduce

Use the indicated commit and install with `npm ci`. Revision `bdd12f6` only changes the journey driver and its regression relative to `7d1ab38`. Both studies run from that revision. Save the linked JSON files from this review separately when comparing a historical checkout.

```sh
out=$(mktemp -d)
node --test tests/swarm.test.js
node tests/swarm.js --seed=20261212 --case=27
for n in a b
do
  TZ=UTC node tests/swarm.js --seed=20261212 --count=10000 --report="$out/journeys-$n.json" --failures="$out/failures"
  node tests/balance.js --seed=594107 --output="$out/policies-$n.json"
done
cmp "$out/journeys-a.json" "$out/journeys-b.json"
cmp "$out/policies-a.json" "$out/policies-b.json"
```
