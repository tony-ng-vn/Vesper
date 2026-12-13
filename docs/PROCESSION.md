# The Procession · The fourth card

Try this against someone who likes to predict your next move. Begin **8, 7, 6**. If you think they will try to undercut your 5 with a 4, play **3**.

In The Procession each player spends the ranks 1 to 8 once. The higher card earns two points unless the cards are consecutive. Then the lower card earns three. Matching cards score nothing. Both players commit before the reveal.

Say you played 6, 7, 8 against a rival’s 8, 7, 6. The score is 2–2 and both hands are 1 through 5. The earlier Expert in your seat now chose 4 with probability **99.9989%**. It had seen three cards in a row and treated the next card as highly predictable. The rival can punish that belief without seeing your choice.

| Your fourth rank | Rival 5 | Rival 3 |
| --- | ---: | ---: |
| **4** | 75.0% | 14.6% |
| **2** | 45.8% | 85.4% |

The entries are shares of match points if one side shuffles its remaining four cards. Each cell has 24 equally likely pairings. A win earns one point, a draw earns half. The [dealer check](../tests/procession-example.test.js) plays all 96 finishes. On these first three reveals the new Expert chooses **4 about 64%** of the time and **2 about 36%**. It leaves itself a way to catch the rival’s 3.

These two full replays show how much a single exchange in the order can matter.

| Turn | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Your final score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rival | 8 | 7 | 6 | 3 | 5 | 2 | 1 | 4 | |
| Your first plan | 6 | 7 | 8 | **4** | 1 | 5 | **2** | 3 | 7–10 |
| Your second plan | 6 | 7 | 8 | **2** | 1 | 5 | **4** | 3 | 12–4 |

The second plan gains six in the fourth round’s margin and five in the seventh. Against a rival who actually follows through with 5, the 4 would have been worth three immediate points. The two replays use scripted choices so you can follow the change in score.

## Why any prediction has a price

A shuffled hand guarantees half the expected match points. Even a rival changing plans after every reveal must play each of their ranks once. Each gets paired with a uniformly random remaining card. No adaptive choice can change the distribution of that pairing. [Counting from the game rules](../tests/bots-endings.test.js) gives 17,207 wins, 17,207 losses and 5,906 draws.

This also limits what a perfect defence could do. If a strategy secured at least half against every rival and earned more against one particular plan, it would earn more than half on average against a uniform rival. The uniform rival gives every deterministic plan positive probability. You can imagine it drawing its response independently at every possible public history ahead of time. That contradicts the shuffle guarantee.

An opponent who wants to exploit a pattern must therefore accept some vulnerability. We chose to risk **two percentage points of match equity** from the opening position.

## All fixed orders and an adaptive reply

These figures average the Expert’s own random choices. The adaptive counter knows the policy and all earlier reveals. It acts before the resident samples a rank.

| Opponent | Earlier Expert | New Expert |
| --- | ---: | ---: |
| Best adaptive reply | 32.14% | **48.00%** |
| Best fixed order for the rival | 37.25% | **48.06%** |
| 8, 7, 6, 3, 5, 2, 1, 4 | 37.25% | 49.87% |
| 1 through 8 | 99.94% | 94.06% |
| 8 through 1 | 99.99996% | 95.19% |
| House | 49.96% | 49.97% |
| Unseen shuffle | 50% | 50% |

The earlier policy scored almost perfectly against someone who always descended. Its worst fixed rival played the order in the replay or exchanged the final two ranks. The new player gives up some pressure against a straight run. Its toughest fixed rival starts **1, 2, 4**. After the 4 any order of the last five ranks has the same expectation.

Of the 40,320 possible rival orders, 38,880 give the new player exactly half in expectation. Their first two cards are neither 1, 2 nor 8, 7, so the player keeps shuffling. Of the remaining 1,440 orders, 1,224 give the resident less than half and 216 give it more. The new player earns 49.97% head to head against the earlier Expert. The gain here is resistance to targeted play. A match against House is still very close.

This comparison covers ordinary Expert games with complete public history and a draw worth half. A player in The Twelve can act on [an exchanged report](PROCESSION-NOTE.md) before the ordinary policy runs. A knockout can give unequal value to a draw. Neither is modelled here. A saved table without the earlier public reveals keeps its previous fallback.

## How to put a limit on the risk

1. Shuffle until the rival has publicly opened with 1, 2 or 8, 7. Look for the next rank in that direction. Abandon the prediction permanently after the first break.
2. For each possible pair of ranks now, count the match results over every pairing of the remainder. This is at most 720 permutations in total. The average over any row or column is the value **V** of shuffling from here.
3. Start with an allowance **B** of 0.02. Choose a distribution that does as well as possible against the predicted rank while guaranteeing at least **V − B** against every other rank. The [player](../server/procession.js) checks candidate targets with a small linear program. A uniform distribution always secures V.
4. A wrong prediction ends the streak and returns the player to shuffling. A correct one earns an expected gain **G** over V under a shuffled continuation. The next allowance is at most **B + G**, capped at 0.20.

The last step preserves the bound. If the prediction is right, the average value after the reveal is V + G. From each resulting hand the next policy can cost at most B + G relative to shuffling. Subtracting leaves at least V − B. If the prediction is wrong the player has already protected V − B. Starting from the forced last round and working back proves the bound even if the rival chooses precisely when to break the streak.

The allowance reflects an **expected** gain from the prediction. Winning three points on the table gives no extra allowance by itself. The server reconstructs earlier forecasts from the revealed ranks each time. There is no new saved state.

| Opening allowance | Maximum allowance | Adaptive floor | Against 1 to 8 | Against 8 to 1 | Largest local exposure |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0.02 | 0.02 | 48% | 69.38% | 69.70% | 2% |
| 0.01 | 0.20 | 49% | 89.92% | 92.34% | 20% |
| **0.02** | **0.20** | **48%** | **94.06%** | **95.19%** | **20%** |
| 0.04 | 0.20 | 46% | 96.80% | 97.03% | 20% |
| 0.02 | 1.00 | 48% | 96.43% | 98.30% | 66.67% |

The last column measures the biggest possible drop in shuffled equity from a single prediction across legal histories. The final setting squeezes more out of a straight run, but the cost of one surprise can reach two thirds of a point at a later decision. The 0.20 cap limits that cost.

## Independent checks

The [study](../scripts/procession-study.js) tracks 139,480 states for the earlier strategy, including terminal states and extra cases where the same hands could come from a streak or a different order. It evaluates all 40,320 fixed rival orders by passing their probabilities forward and computes the best adaptive reply backwards. The [independent replay](../tests/procession-example.test.js) uses the dealer to verify both policies’ expectations against the fixed order above.

For the new strategy, the study keeps the exact order of both hands up to the first broken prediction. It checks 57,921 histories, including choices the policy itself would never make. Each prefix ending a streak represents all possible orders of the remaining cards. The script checks the shuffle values independently, compares every active distribution with the one reconstructed by the player, and checks the cost bound at each node. See the [values by opening](checks/procession.json). Calculations use floating point and check agreement within 10⁻⁸.

```sh
node --test tests/procession.test.js tests/procession-example.test.js
node scripts/procession-study.js > /tmp/procession.json
cmp docs/checks/procession.json /tmp/procession.json
node --expose-gc scripts/procession-profile.js --batches=32 --tables=12 --seed=416701
```

## Cost at the table

The [timing rows](checks/procession-timing.csv) come from seven paired launches on Node v24.22.3, pinned to one logical CPU on a shared Linux worker. Other cores were active. Each launch timed 12,288 calls to the Expert, including seat projection, with ranks chosen independently of its answer for the next position. This keeps the public histories identical between versions. Their hashes match on every pair. The four sets are equally weighted, with the rival shuffled, ascending, descending or following the replay above.

| Median across processes | Earlier | New |
| --- | ---: | ---: |
| First decision after loading and dealing | 8.856 ms | 0.832 ms |
| Warm mean CPU per call | 88.5 µs | 43.4 µs |
| One call, elapsed p95 | 483 µs | 152 µs |
| Twelve tables in succession, elapsed p95 | 6.178 ms | 1.846 ms |
| Warm mean CPU against a shuffled hand | 87.7 µs | 6.0 µs |
| Warm mean CPU against a descending hand | 89.0 µs | 73.8 µs |

The longest burst of twelve calls was 88.10 ms earlier and 49.74 ms now. These timings omit network traffic, storage and scoring the scripted moves. They include all eight decisions per table, even the forced last rank. Two warmup batches per set are excluded. The profiler retains timings and requests garbage collection at memory checkpoints. Median heap use after warmup was 9.40 MB earlier and 9.42 MB now. The final byte count of array buffers increased by 392 across versions.

To reproduce the source comparison, apply only the Loadstone server changes from `10c0ebe` to `be7b2e2`, then add the new Procession player to one copy. The earlier ranks function and the extracted one use the same arithmetic. The profiler reports microseconds. Elapsed times will vary.

```sh
root=$(mktemp -d)
mkdir "$root/earlier"
git archive be7b2e2 server 'public/*.js' scripts/bot-tools.js package.json | tar xf - -C "$root/earlier"
git diff -U2 10c0ebe^ 10c0ebe -- server/bots-duels.js server/loadstone.js server/loadstone-book.js > "$root/load"
(cd "$root/earlier" && git apply "$root/load")
build=$(git log -1 --diff-filter=A --format=%H -- server/procession.js)
git show "$build:scripts/procession-profile.js" > "$root/earlier/scripts/procession-profile.js"
ln -s "$PWD/node_modules" "$root/earlier/node_modules"
cp -R "$root/earlier" "$root/current"
git diff -U2 "$build^" "$build" -- server/bots-duels.js server/procession.js > "$root/changes"
(cd "$root/current" && git apply "$root/changes")
header=yes
for seed in 416701 416702 416703 416704 416705 416706 416707
do
  if test $((seed%2)) = 1
  then order="earlier current"
  else order="current earlier"
  fi
  for version in $order
  do
    (cd "$root/$version" && node --expose-gc scripts/procession-profile.js --batches=32 --tables=12 --seed=$seed --row=$version --header=$header)
    header=no
  done
done
```
