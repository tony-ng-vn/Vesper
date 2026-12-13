# Loadstone · Why open with one?

At a limit of **11**, your 1 cannot score. It ties the opposing 1 and loses to every other weight. A 6 scores six against everything except another 6. Yet a player who always begins with 6 can be beaten by opening with 1.

There are seven rounds. Each player uses each weight from 1 through 7 once. At the start of every round both see a new limit from 6 through 11. The heavier weight scores its face value if the pair fits. On overload the lighter weight scores its own value. Equal weights score nothing.

Here is what happens if you commit the indicated pair at 11 and play optimally thereafter. The entries are your expected share of match points. A win earns one and a draw earns half.

| Your opening | Rival 1 | Rival 6 | Rival 7 |
| --- | ---: | ---: | ---: |
| **1** | 50% | **53.23%** | 14.94% |
| **6** | 46.77% | 50% | **68.01%** |
| **7** | **85.06%** | 31.99% | 50% |

Six against one puts you six ahead. Six against seven also puts you six ahead. The difference is what your rival kept. In the first case you still have to unload your 1 while the rival has both heavy weights. In the second you disposed of their 7. Against someone expecting a 6, the 1 can be a useful sacrifice. Against someone expecting the sacrifice, a 7 is costly to face.

One equilibrium mixes 1, 6 and 7 in proportions **31.98%, 62.27% and 5.75%**. Against that mix, each of the three choices earns half a match point on average. All four other weights earn less. The [complete matrices](checks/loadstone.json) include every rival choice at every opening limit.

## Test it with two weights left

You trail **11–12**. You hold 3 and 4, your rival holds 1 and 5, and this round’s limit is 8. The 4 scores four against **either** reply. Should you always take those points?

| Play now | Rival 1, then 5 | Rival 5, then 1 |
| --- | ---: | ---: |
| 3, then 4 | 1/2 | 0 |
| 4, then 3 | 1/3 | 1 |

Against 1, taking three now leaves 4 against 5. You win if the last limit is 6, 7 or 8. Taking four leaves 3 against 5. Now you win only on 6 or 7. Against 5 the present limit matters. Three plus five fits exactly, handing over five points. Four plus five tips the scale in your favour.

Use 3 with probability **4/7** and 4 with probability **3/7**. Either reply then gives you 3/7 of a match point on average. Your rival can hold you to that by choosing 1 with probability 6/7. In particular, choosing 4 every time lets the rival cut your return to 1/3.

To reach the position, the first five limits are 7, 10, 10, 9 and 9. Play 1, 6, 2, 5 and 7 against 2, 3, 4, 7 and 6. The [dealer test](../tests/loadstone.test.js) plays those rounds and all 24 possible finishes.

## What changed for Expert

The former player balanced the immediate margin against the cost of spending a weight. With three weights left it switched to a search that also rewarded the final margin. A rival who knows that policy has a useful opening at limit 9. The earlier Expert played 5 about **97.67%** of the time. Opening with 1 held it to **34.91%** even if both players switched to optimal play after that single exchange.

| Public limit | New opening mix by weight | Reply to the earlier policy | Earlier player’s points after that reply |
| --- | --- | ---: | ---: |
| 6 | 1 at 47.03%, 2 at 1.59%, 3 at 51.38% | 1 | 49.56% |
| 7 | 2 at 58.95%, 3 at 3.71%, 4 at 37.34% | 2 | 43.59% |
| 8 | 2 at 58.95%, 3 at 3.71%, 4 at 37.34% | 1 | 41.78% |
| 9 | 1 at 7.35%, 5 at 64.30%, 7 at 28.34% | 1 | 34.91% |
| 10 | 1 at 7.35%, 5 at 64.30%, 7 at 28.34% | 1 | 35.19% |
| 11 | 1 at 31.98%, 6 at 62.27%, 7 at 5.75% | 1 | 46.77% |

The last two columns allow a counter on the first choice alone. Now allow a different best reply at **every** decision, chosen before the resident samples a move. Average across all opening limits.

| From the opening deal | Earlier Expert | New Expert |
| --- | ---: | ---: |
| Points against a best response | 23.9983% | 50.0000% |
| Points against House | 50.5944% | 52.5289% |
| Draws when two copies meet | 61.6078% | 42.7120% |

Head to head, the new Expert earns **51.3905%** of the points against the earlier one. A rival who knows the earlier strategy can target its weaknesses. The new player has to protect itself against a much wider range of replies. Against that strongest possible reply, the new player’s return rounds to half. The computed value before rounding is 0.4999999997.

When two new Experts meet, a seat has at least two choices with a probability of 5% or more on **4.48 of the seven turns** on average. This counts decisions on the paths those policies actually reach. It gives players a reason to reconsider a familiar opening even when both know how the game works.

These figures describe the specified policies with independent sampling. They cannot predict the habits of a human opponent. Loadstone also opens the third edition’s final in The Twelve. A tied series favours the higher qualifier. The solver values a drawn game at half. In a [separate study of series play](LOADSTONE-SERIES.md), a player who would normally mix 6 and 7 has reason to play 6 every time under one forecast of the remaining legs.

## How to check the calculation

1. Start with the two full hands and zero margin. Generate every successor pair of hands and margin. For a given pair of weights the scoring rule changes at most once as the limit rises, so the two extreme limits suffice to enumerate successors.
2. Solve in reverse order. Empty hands yield the sign of the final margin. For each of the **six** current limits, build a matrix whose entry is the next position’s value after scoring the pair and removing the two weights. Use [linear programming](../public/gold.js) to find a distribution that maximizes the worst expected return against any one column. Average the six values **after** solving. Each player sees the limit before acting.
3. Check each matrix from both seats. Price every pure reply to the proposed row distribution. Price every pure opening against the opposing distribution. The gap bounds the uncertainty in that local matrix. Any mixed deviation is a weighted average of its pure options.
4. Compute a [separate best response](../scripts/loadstone-study.js) against the actual resident at every step. This pass uses the stored values and the resident’s own calculation at the table. It propagates the worst continuation each time. A second pass through the same cells weights the actual policies to compare opponents.

There are 68,637 nonterminal positions before revealing the limit and 411,822 with the limit. Swapping the two seats is included in that count. Positions with the same remaining hands and the same margin can be combined because nothing else affects later scoring. The computations use floating point. The maximum observed local gap was below 10⁻¹² in signed value. The largest cumulative shortfall for an actual decision at a known limit was below 10⁻⁸. Converting signed values to match points halves those differences.

The [resident](../server/loadstone.js) uses only its visible weights, public reveals, current scores and limit. A fixed table lists 12,002 continuation values, rounded to the nearest billionth. Reversing the hands and negating the lead reverses the value. Already decided results need no entry. When four weights remain, at most sixteen pairs of three-weight hands need a fresh calculation. Each sees six possible next limits. The remaining table lookups cover two, four, five and six unspent weights per side. The last pair needs only a count of the limits under which it fits.

## Cost at the table

The [ten runs](checks/loadstone-timing.csv) use Node v24.22.3 on a shared Linux worker pinned to one logical CPU. Each pair starts fresh processes in alternating order. Every game saw the same limits as its partner. The first decision used a limit of 11, after importing the game and dealing the table. The new player decodes its fixed table during that action. Each process then warmed up with four batches of twelve games, followed by 32 timed batches. That is **5,376 timed choices per process**, 26,880 per version.

| Median of the five process results | Earlier Expert | New Expert |
| --- | ---: | ---: |
| First decision, elapsed | 5.297 ms | 6.168 ms |
| Warm CPU per choice, mean | 399.9 µs | 35.4 µs |
| Warm individual choice, elapsed p95 | 1167 µs | 175 µs |
| Twelve tables, elapsed p95 | 24.383 ms | 2.226 ms |
| Twelve tables, elapsed p99 | 48.205 ms | 3.919 ms |

In each twelve-table batch the same seat at each table moved in succession on one thread. The burst clock includes all twelve decisions, the game’s normal resolution work and lightweight checks. There is no browser, socket or database in this measurement. Elapsed times include OS scheduling. Thread CPU ticks can be coarse, so use the mean over many decisions rather than individual CPU readings.

The first choice took longer in each pair. The difference between the two medians was 0.87 ms. The median of the five paired increases was 1.49 ms. The warm path was cheaper across the five pairs. Occasional stalls remained. The slowest twelve-table burst took 456.79 ms before the change and 24.54 ms afterward. These samples cannot guarantee a latency ceiling.

With garbage collection requested before each memory sample, the first new decision retained **96,016 bytes** of decoded arrays. In every run the array total after warmup matched the total at the end. The new process held 99,272 more array bytes than the earlier one after warmup, including scratch space. Median warm heap usage was 9.34 MB versus 9.06 MB earlier. The profiler itself retains individual timings during the run. Heap and resident process sizes include the host runtime and other games.

## Reproduce

```sh
node --test tests/loadstone.test.js tests/loadstone-review.test.js
node scripts/loadstone-book.js
node scripts/loadstone-study.js > /tmp/loadstone.json
cmp docs/checks/loadstone.json /tmp/loadstone.json
node --expose-gc scripts/loadstone-profile.js --tables=12 --batches=32 --seed=563981
```

The book command checks every stored value. Add `--write` to rebuild the compressed source. The study computes payoffs over all future limits. Allow a minute or more on a busy worker. Small differences in floating point or the compression library can affect byte comparisons. The profile uses only local, synthetic game states. No server or database is needed.

The timing comparison uses the earlier game code at `be7b2e2` twice, changing only the Loadstone player. Apply the introducing commit’s server changes to the second copy. The source labels in the CSV are supplied by the caller. The final column hashes the public limits in play order. Each pair at the same seed should match.

```sh
root=$(mktemp -d)
mkdir "$root/earlier"
git archive be7b2e2 server 'public/*.js' scripts/bot-tools.js package.json | tar xf - -C "$root/earlier"
build=$(git log -1 --diff-filter=A --format=%H -- scripts/loadstone-profile.js)
git show "$build:scripts/loadstone-profile.js" > "$root/earlier/scripts/loadstone-profile.js"
ln -s "$PWD/node_modules" "$root/earlier/node_modules"
cp -R "$root/earlier" "$root/current"
git diff -U2 "$build^" "$build" -- server/bots-duels.js server/loadstone.js server/loadstone-book.js > "$root/changes"
(cd "$root/current" && git apply "$root/changes")
header=yes
for seed in 563981 563982 563983 563984 563985
do
  if test $((seed%2)) = 1
  then order="earlier current"
  else order="current earlier"
  fi
  for version in $order
  do
    (cd "$root/$version" && node --expose-gc scripts/loadstone-profile.js --batches=32 --tables=12 --seed=$seed --row=$version --header=$header)
    header=no
  done
done
```
