# How long does a guest wait?

Taking a nearby seat got much faster. **Crowded tournaments and 3D rooms can still be slow.** With 100 local guests and shared journals, the slowest 5% of turns took about 304 ms or longer. The p95 and p99 times below mark the start of the slowest 5% and 1%.

See [release #200 versus frozen 2.4](BROWSER-PAIRS.md) for matched browser settings and later experiments. These [historical samples and digests](checks/engineering.json) explain the earlier progress reports. Each comparison applies to the stated task and setup.

## What cleared the target?

| Question | Measured result | Verdict |
| --- | --- | --- |
| 100× faster operation? | [Expert Lantern Hunt opening](../tests/dealer-openings.js) took 2,246 → 7.40 and 2,306 → 7.02 µs per call in two warm comparisons. | **303× and 329×** on the first move only. A new process must still build the search table. |
| 20× faster bottleneck? | After drawing a 2 in [Twenty One](../tests/bot-latency.js), the House player used 76.468 → 1.466 µs of thread CPU per call. | **52.2×** on that single decision. |
| 50% less guest traffic? | [100 guests at 50 private Crown tables](../bench/party.mjs) used 1,137,181,077 → 8,666,826 bytes. The older five-route browser test used 140,350,398 → 68,819,037 bytes. | **99.2% less** for sockets and **51.0% less** across those browser visits. The three WebGL routes saved **43.2%** together. |
| 50% faster important actions? | [Taking a nearby seat](../tests/seat-return.mjs) took 13,466 → 533 ms from input through visible controls. | **96% less waiting** in three desktop pairs. The same change added 1.43 s to the median warm reload. |
| 80% less latency overall? | A separate [first-view change](../tests/vista-entry.mjs) reduced warm desktop interaction time from 17.11 to 12.64 s and cold from 13.21 to 12.54 s. The first cold 3D view arrived 143 ms later. | **The 80% goal remains open.** Those waits fell 26% and 5%. |
| 100 simultaneous players with low latency? | [Eight simultaneous seasons](STORAGE-PROFILE.md) ran for 96 competitors and four observers. Shared journals brought the returning guests’ p95 turn time from 647 to 304 ms. | **Local capacity demonstrated.** p99 was still 456 ms before internet and display delays. |
| 100,000 hours of meaningful competition? | [Accelerated rules](../tests/bot-soak.js) completed 454,504 matches with 9,964,829 actions in 674.42 real seconds. | **The clock was simulated.** Game policies made 1,274,230 choices. The rest sampled legal moves. |
| Seven consecutive days? | [Recovery tests](ENDURANCE.md) advanced seven calendar days on each store. A separate PostgreSQL test ran four real hours. | **A live week is unverified.** Calendar tests restart workers. The live run included quiet periods. |
| 240 FPS on an ordinary laptop or 100× visible detail? | [21 rooms in 2.4](checks/release/sweep.json) produced 504 intervals with median 133 ms and p95 433 ms on software graphics. At 240 FPS each frame gets 4.17 ms. | **Neither target is verified.** No physical laptop was tested. [Garden walk](GROUNDS.md) geometry rose from 80,083 to 91,335 median triangles. Geometry alone cannot measure what a player sees. |

## Why the baselines matter

**Crown & Ash recovered from a regression.** The median over 21 desktop turns fell from 1,170.3 to 192.5 ms between `1e5c937` and `42fb054`. A separate comparison from 2.4 (`a63314a`) to `42fb054` showed a rise from 196 to 235 ms. Desktop seating also worsened from 2.43 to 11.24 s and cold interaction from 6.83 to 8.22 s. The five-route byte totals above come from this second comparison, with 15 visits per build including reloads.

The seat experiment applied the `ceb6761` changes to `1e5c937` with the floor renderer from `664e982`. After closing the map and pressing **E**, the wait for seat controls to appear in the page fell from 5,867 to 119 ms. The longer wait in the table includes visibility and two animation callbacks. The four later reload pairs started at `ceb6761` and tested a candidate for `6278caf` before the final prompt and timing fixes. [The browser harness](../bench/README.md) cannot time physical display refresh.

**The critical path still has long pauses.** In the [dealer test](../tests/dealer-load.js), reusing each validated seat view cut view calculations from 46,497 to 15,499. Across 96 updates of 100 tables each, the median count exceeding 20 ms fell from **54 to 23** for CPU and **73 to 49** for elapsed time. All three pairs reproduced 53,430 decisions in 2,747 matches. This test excludes storage and transport.

**Private games sent less data to guests.** The Crown test included four steps per guest, 700 decisions and one reconnection. One 2.4 run is compared with the median of three runs using grouped rosters (`3cc1655`, protocol 4). Median response fell from 381 to 35 ms. The relay counts TCP payload in both directions. This socket test excludes browser assets, TLS and retransmissions.

**Shared journals mainly reduced database traffic.** At `b8e1739`, two PostgreSQL workers hosted one inline and one [shared-journal](JOURNALS.md) visit with different deals and 4,012 and 3,965 choices. Database bytes per choice fell **64.3%**, from 249,247 to 88,989. Guest bytes stayed near 5,742. Turns above 500 ms fell from 419 to seven. Still, 271 of 403 lock reads and 244 of 373 write exchanges exceeded 20 ms. An earlier trial found [notifications](POSTGRES-MAIL.md) helped a quiet pair but raised busy p95 from 188 to 247 ms. Leave them off unless tested under the intended load. Shared journals require a backup and offline conversion.

## Which clock ran?

- **Rules** at `3f78d92` used seed 391831. The clock advanced **100,000.145 hours** using 1–88.999 synthetic seconds per non-forced choice. Forced moves added zero. Concurrent choices shared a clock. Restarting after match 394,000 reproduced the remaining 60,504 matches and final digest. This workload excludes browsers, databases and networking.
- **Guest journeys** ran sequentially at `bdd12f6`. [Two matching runs](checks/verified-journeys.json) each completed 10,000 journeys and 11,538 matches with **225,833 scored decisions** across 61 games. Keep 1,495 private turnovers separate. This supersedes the interim 226,797 count. [2.4](SWARM.md) used older rules. A [policy test](checks/verified-policies.json) separately replayed 1,000 matches and 17,575 decisions. [Repeat both studies](RECHECK.md).
- **Real connections** used protocol 2 before The Twelve. Over four hours, 100 clients completed 6,000 Crown matches with 120 seat interruptions. All 12,000 foreign review requests were denied. No connections dropped unexpectedly. The outbox ended empty. In [separate worker-loss tests](HOSTED.md), PostgreSQL recovered all 50 matches. The database-free preview recovered none. Both tests ran locally.

## Where rendering still costs time

The [five 2.4 renderer variants](checks/release/variants/comparison.json) tested lighting, visibility, staging, surface shading and a depth prepass. Visibility plus staging reduced submitted triangles from 99,888 to 65,754 per frame at the same resolution. Median frame time **rose** with [control first](checks/release/quiet/comparison.json), 125.8 → 133.9 ms, and [release first](checks/release/quiet-reverse/comparison.json), 134.8 → 144.1 ms. Later, only direct rendering among [five movement candidates](MOVEMENT.md) passed all tested poses. [Card Salon motion checks](SALON.md) catch defects a still image can hide.

Changing the software shader from `dcfe38c` to `8e9a864` reduced time for 18 completed 1240 × 780 frames from 67.11 to 60.81 s. Frame p95 **rose** from 5.03 to 5.29 s. A readback forced completion. These timings exclude input. Across two builds, 35 sampled raw image pairs matched.

[200 clockwork vehicles](checks/FX-200/index.html) run in a separate scene. With 1,600 moving parts, 4,800 sparks and 200 lights, the revised pooled path (`9882250`) uploaded 108,800 instead of 160,000 bytes per frame. [Nineteen raw image pairs](checks/FX-200/pixel-checks.json) matched at three resolutions. **Zero of 384 timed frames** at 960 × 540 met either 120 or 240 Hz. The fastest frame took 158.16 ms. The revision won [13 of 24 paired ticks](checks/FX-200/paired.json). Throughput remains inconclusive.

## Repeat a comparison

Use Node 24.22.3 with `npm ci` in each tested checkout. Start from clean outputs. Alternate which build runs first. Keep the same browser, load, resolution and input path. Times will vary. Compare output digests before interpreting speed.

| Test | How to reproduce |
| --- | --- |
| Browser and guest bytes | Follow the [paired visits guide](../bench/README.md). Use `REPEAT=3 node bench/pairs.mjs ../before ../after desktop phone fallback rooms gardens` with a fresh `RESULTS` directory. For each Crown build set `SOURCE_DIR` and a separate `RESULTS`, then run `WALK_STEPS=4 REPEAT=3 node bench/party.mjs 100`. |
| Fixed decision | Copy `tests/bot-latency.js` from `2395b07` into the 2.4 test directory. Run `node tests/bot-latency.js --fixed --output=before.json` there. In the sibling `2395b07` checkout run `node tests/bot-latency.js --fixed --check=../before/before.json --output=after.json`. Compare median CPU across three processes per side. |
| Opening and dealer | Follow the commands below. Use two opening pairs and three dealer pairs. The later [Lantern strategy](LANTERN.md) at `0f3319c` allows deliberate misses. Its timings need a separate test. |
| Hours and storage | At `3f78d92` run `node tests/bot-soak.js --seed=391831 --hours=100000 --output=run.json`. Add `--resume` only for the same code and options. [Endurance](ENDURANCE.md) gives the four-hour and calendar commands. The current fixture caps a real run at five hours. Use the [SQL meter](STORAGE-PROFILE.md) for current two-worker tests. |
| Graphics | The [renderer lab](EXPERIMENTS.md) provides the archived control and a release comparison. Use [matched angles](MOVEMENT.md) and the [two-order vehicle test](EFFECTS.md) separately. Original exploratory variants are recorded as measurements. |

<details>
<summary>Reconstruct the historical dealer test from a local Git clone</summary>

Both versions use the same code for private messages. The opening probe includes 36 targets, fresh tie-breaking, two warm-ups and 11 batches of 720 calls.

```sh
set -eu
out=$(mktemp -d)
for arm in before after
do
  mkdir "$out/$arm"
  git archive 3f78d92 server package.json package-lock.json 'public/*.js' | tar -x -C "$out/$arm"
  git archive 6a83a68 server/network.js server/store.js server/stream.js public/stream.js | tar -x -C "$out/$arm"
  git archive a4a5612 tests/dealer-load.js tests/dealer-openings.js | tar -x -C "$out/$arm"
  (cd "$out/$arm" && npm ci)
done
git diff 3f78d92 a4a5612 -- server | git -C "$out/after" apply
for probe in dealer-openings dealer-load
do
  extra=
  if [ "$probe" = dealer-load ]
  then
    extra=--trials=8
  fi
  node "$out/before/tests/$probe.js" $extra --output="$out/$probe.json"
  node "$out/after/tests/$probe.js" $extra --check="$out/$probe.json" --output="$out/$probe-after.json"
done
```

</details>
