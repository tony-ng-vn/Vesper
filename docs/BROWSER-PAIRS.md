# What changed for a guest?

**A full set of 15 visits transferred 51.14% fewer bytes. Taking a nearby seat improved across all four table routes. A cold 3D scene still took longer to become fully interactive on this software renderer.** These measurements distinguish the broad release comparison from the later packaging experiment.

## Fifteen visits to each house

The frozen 2.4 game was compared with `531f63f`, the tree merged in #200. All 426 tracked browser, server, script, API and package files in the baseline matched `a63314a`. The same driver alternated which version ran first. Each of five paths ran three times per build from a fresh browser and guest, including a cold and repeat load. The four table routes include the journal, seat, film, Crown match, review, swap and saved history. The gardens route follows the approach into the house.

| Relay total across all visits | 2.4 | #200 |
|---|---:|---:|
| Guest to host | 1,666,879 B | 1,906,555 B |
| Host to guest | 139,442,818 B | 67,037,675 B |
| **Both directions** | **141,109,697 B** | **68,944,230 B** |

The aggregate sums all samples. It counts local HTTP headers, WebSocket framing and data in both directions. IP and TLS overhead are excluded. Guest requests grew by 239,676 bytes. The result applies to this specific mix of visits.

| Median visit | Bytes before | Bytes after | Reduction | Time to sit, ms |
|---|---:|---:|---:|---:|
| Desktop 3D | 10,228,303 | 5,432,652 | 46.9% | 3,116 → 832 |
| Phone 3D | 10,118,326 | 5,355,272 | 47.1% | 3,415 → 585 |
| Phone without WebGL | 6,020,406 | 2,609,942 | 56.6% | 845 → 150 |
| Explicit Room view | 9,598,572 | 2,685,890 | 72.0% | 4,017 → 770 |
| South Gardens | 10,818,455 | 6,898,232 | 36.2% | No seat on this route |

Before the changes, Chromium attributed 13.30 MB to the Crown film, 9.93 MB to the full probe file, 8.90 MB to the full vista file and 8.75 MB to the furniture kit across the 15 visits. The later house streams nearby lighting and uses a different delivery format. Its largest measured media paths are the Crown film at 10.59 MB and the ashlar and royal materials at 4.30 and 4.01 MB. See the [top paths and samples](checks/browser-pairs.json). Browser counters omit some protocol costs. Use the relay for totals.

## When can the guest act?

| Median elapsed time | Cold interactive, ms | Repeat interactive, ms | Cold 3D target, ms |
|---|---:|---:|---:|
| Desktop | 14,813 → 15,898 | 15,317 → 17,511 | 7,963 → 8,786 |
| Phone | 11,847 → 13,106 | 16,130 → 12,821 | 6,776 → 9,278 |
| Phone without WebGL | 2,209 → 2,041 | 1,255 → 1,318 | — |
| Room view | 8,389 → 5,318 | 5,089 → 2,457 | — |
| South Gardens | 23,147 → 27,092 | 21,331 → 21,775 | 13,863 → 16,574 |

The new interim Room controls became available at medians of 4.85, 5.66 and 6.41 seconds on desktop, phone and gardens respectively. The interactive measure requires the requested target and two animation callbacks. Selecting a seat from the interim room can avoid waiting for that point. It would be misleading to substitute the time when the mask faded for the time when the 3D controls were ready.

The games ran under Chromium 156 on a shared Linux Xeon host with SwiftShader and two logical CPUs assigned to this comparison. Every non-socket request completed before the first 3D target in all 18 cold 3D visits. Separate instrumented captures show more work on the first frame. The desktop route grew from 74 to 81 draws and 317,590 to 334,080 submitted triangles. The gardens route grew from 169 to 188 draws and 591,914 to 670,070 triangles. Reflections now use four samples. The trace cannot separate driver time from CPU contention. A trial hinting the two Three.js files reduced their request span without consistently improving the full route. It was rejected.

For the four table routes pooled, median seat time fell from 2,956 to 618 ms. Film start fell from 1,466 to 1,297 ms, a review swap from 364 to 326 ms and history from 355 to 231 ms. The opening deal rose from 692 to 724 ms, initial review stayed near 298 ms and pooled journal time rose from 1,234 to 1,439 ms even though individual route medians improved. Three pairs per profile are sensitive to outliers. The raw action arrays include the seven rounds and reveal the slow cases. The 80% overall latency goal remains open.

## Five ways to deliver the same client

[Entry experiment](checks/first-play.json) on the development build from `7ae28cc`, with the selected approach integrated in `ef90b4d`. All variants use the same browser and rules on a 390 × 844 simulated phone without WebGL. The rate limit is 10 Mbit/s down and 5 up, with a requested 55 ms delay. Each variant took every position once in five rounds. Server boot and build time are excluded.

| Median | Cold scripts | Both loads, B | First controls, ms | Cold interactive, ms | Warm interactive, ms |
|---|---:|---:|---:|---:|---:|
| Source modules | 34 | 436,423 | 1,396 | 2,212 | 1,645 |
| Split code, no hints | 8 | 340,309 | 1,339 | 2,267 | 1,515 |
| Hint the entry file | 8 | 340,249 | 1,166 | 1,972 | 1,366 |
| **Hint shared entry imports** | **8** | **341,218** | **981** | **1,969** | **1,310** |
| Hint both | 8 | 341,061 | 1,231 | 2,128 | 1,275 |

Entry-only and shared hints were effectively level for cold interaction. Shared hints gave the earliest controls. The chosen split leaves the world, analysis and season studies on demand. A separate eight-pair comparison reduced cold plus repeat bytes from 435,677 to 341,059. Cold interaction moved from 3,313 to 2,880 ms, repeat interaction from 2,010 to 1,733 ms. First contentful paint took 50 ms longer cold and 64 ms longer warm in that comparison.

In two very busy one-CPU 3D pairs, the split build saved 3.1% of full-visit bytes. Cold interactive time rose 4.4% and warm interactive time fell 43.2%. The cold and repeat results were noisy, with some individual operations slower. Use the bundle for its transfer and entry benefits. Do not project those savings onto frame rate, the original 15 visits or the entire deployment.

Three more desktop pairs on two logical CPUs alternated the original modules and the split from `ef90b4d`. Median full visit traffic fell from 5,435,874 to 5,268,159 bytes. Cold interaction improved from 16,462 to 12,829 ms, but repeat interaction took 15,395 ms instead of 13,862 ms. Taking a seat took 1,155 and 1,171 ms respectively. The conflicting latency results are a reason to keep the source module option. The raw samples are under `twoCPU3D` in the [entry data](checks/first-play.json).

## Repeat

Use Node 24, Chromium, two separate checkouts of the source revisions and a current checkout for the driver. Run `npm ci` in each. Set the paths to the two checkouts and choose fresh output directories.

```sh
REPEAT=3 CAPTURE=1 TIMEOUT=240000 RESULTS=captures/compare node bench/pairs.mjs "$BASELINE" "$HOUSE_200" desktop phone fallback rooms gardens
node bench/compare.mjs captures/compare/before captures/compare/after
REPEAT=5 RESULTS=captures/policies node bench/client-lab.mjs
node bench/compare.mjs captures/policies/native captures/policies/shared
# Compare both modes on the same 2.5 checkout, then repeat on an idle host.
for i in 0 1 2
do
  order="0 1"
  if [ "$i" = 1 ]
  then
    order="1 0"
  fi
  for mode in $order
  do
    VESPER_PACKED=$mode INDEX=$i CAPTURE=1 TIMEOUT=240000 RESULTS="captures/mode-$mode" node bench/visit.mjs desktop
  done
done
node bench/compare.mjs captures/mode-0 captures/mode-1
```

[Measurement definitions](../bench/README.md) · [Broader engineering evidence](ENGINEERING-EVIDENCE.md) · [Independent policy and journey checks](RECHECK.md)
