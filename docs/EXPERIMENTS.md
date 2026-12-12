# Choosing the Vesper 2.4 renderer

[Inspect original pixels, frame timings and room costs](Benchmarks.html) · [Compare action effects](checks/FX/index.html) · [Playtest record](STATUS.md)

The most reliable improvement was reducing how much static geometry reaches the GPU. On the 54-frame walk we sent **65,754 triangles per frame instead of 99,888**, with 40 average draws in both versions. The submitted triangle count fell 34.2% at the same resolution. Timing fluctuated with other work on the machine. Treat the geometry saving as repeatable and the frame times as observations of this host.

## The experiment

Five parallel workers each developed a drop-in implementation of the live renderer in an isolated source file. The house, games, player actions, light bake, scene graph inputs, server and assets stayed common. The browser harness intercepted just the world module, launched a new Chromium for each build and recorded the input SHA-256. Only one renderer is shipped. No experimental branch is required to play.

Candidates had to enter the Arena, Living Quarters and Orangery, load the room, move through the same shallow turn and walk, settle and open the journal. Each run used the same camera poses, reduced-motion preference, 1088 × 680 desktop viewport, SwiftShader graphics adapter and 644 × 402 motion buffer. Three untimed steps preceded the measured path in each room. A one-pixel readback serialized each measured frame so the work completed. It adds latency. Median and p95 use the elapsed render call including that wait. CPU submission ends before the readback. The profiles also keep each frame interval, memory sample, call count, live geometry count and texture count.

An initial pilot sampled a stale count of pending maps. A live getter and explicit room, motion and ready checks replaced that measurement. The complete comparison used this corrected instrumentation. The reference and each alternative completed all three rooms and the journal check. Compare these [42-frame profiles](checks/release/variants/comparison.json). Times are milliseconds. Heap is peak sampled JS heap in MiB. Load includes starting the game and waiting for the first ready frame.

| Approach | Load | p50 | p95 | Submit | Calls | Triangles | Heap | Lowest moving SSIM |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [Control](checks/release/variants/control.json) | 5,620 | 145.0 | 276.6 | 1.6 | 40 | 99,905 | 147.50 | 1 |
| [1 · Vertex lighting in motion](checks/release/variants/v1.json) | 7,468 | 194.2 | 350.2 | 1.9 | 40 | 99,905 | 131.15 | 0.958712 |
| [2 · Visibility by mesh region](checks/release/variants/v2.json) | 10,748 | 233.1 | 436.9 | 3.2 | 40 | 65,757 | 95.06 | 0.996738 |
| [3 · Geometry staging and cache](checks/release/variants/v3.json) | 9,683 | 163.4 | 258.9 | 2.1 | 40 | 99,905 | 88.99 | 1 |
| [4 · Shading and texture sampling](checks/release/variants/v4.json) | 6,162 | 274.7 | 575.5 | 2.5 | 40 | 99,905 | 58.10 | 1 |
| [5 · Depth prepass](checks/release/variants/v5.json) | 5,905 | 171.0 | 240.6 | 2.1 | 47 | 112,719 | 58.87 | 1 |
| [Combined exploratory build](checks/release/variants/composite.json) | 9,715 | 178.8 | 268.0 | 2.6 | 40 | 65,757 | 66.45 | 0.958712 |

The control won the median on this pass. The depth prepass had the lowest p95, with seven additional draws and extra geometry. The vertex shader changed light halos. The fourth variant did poorly on the software renderer. Combining everything inherited the halo change. The second approach reduced work consistently and the third reduced allocation pressure and bounded the lifetime of room data. We integrated these two, retained the original surface shading and repeated the experiment. This selection prioritizes fidelity, correct occlusion and a predictable resource ceiling.

## The combination

The [first paired run](checks/release/paired/comparison.json) used 18 measured steps in each room. The [control](checks/release/paired/control.json) ran first. In the [selected build](checks/release/paired/release.json), median serialized render time fell from 248.2 to 154.5 ms. The 95th percentile fell from 416.8 to 346.4 ms, CPU submission from 2.5 to 2.1 ms and peak sampled heap from 153.95 to 82.12 MiB. First readiness took 10.46 and 5.29 seconds respectively.

All three sampled motion images had identical RGB values. The settled Arena changed ten pixels and the Orangery changed six. No pixel's mean absolute RGB difference reached 24 out of 255. The Living Quarters still matched exactly. The comparison measures blockwise luminance SSIM in 8 × 8 tiles and absolute RGB channel differences at the actual buffer dimensions. The earlier 14-step comparison showed some glow variation near a glass arch. Three poses do not establish pixel equivalence at every position.

The [reverse order trial](checks/release/reverse/comparison.json) began while a 4K recapture and other tests were active. At 283.8 ms median and 735.7 ms p95, the selected build ran slower than the control at 238.4 and 366 ms. The cost was concentrated in the Arena during that overlap. Lowest motion SSIM was 0.994509. A larger area changed in the Living Quarters than in the first trial. These two runs cannot separate host contention, asynchronous lighting and renderer cost. We added a full indirect-light check to each sample and a comparison guard for room order, resolution, motion state, adapter class and scene target type. A prefetch that reaches its deadline now gets one active retry.

## Quiet repeat on the final code

We stopped overlapping our computational tests and ran the same 54-frame comparison in both orders. Both release profiles identify the final renderer by its SHA-256 beginning with `f48b9a8a`. The sample-by-sample comparisons required matching settings and a loaded indirect colour field. The report viewer now uses these measurements and the uncompressed frames from the first quiet pair.

| Order | Build | Load ms | p50 ms | p95 ms | Submit ms | Peak heap MiB | Triangles |
|---|---|---:|---:|---:|---:|---:|---:|
| [Control first](checks/release/quiet/comparison.json) | Control | 5,313 | 125.8 | 190.4 | 1.4 | 139.78 | 99,888 |
| | Selected | 4,476 | 133.9 | 185.2 | 1.7 | 76.41 | 65,754 |
| [Selected first](checks/release/quiet-reverse/comparison.json) | Selected | 5,676 | 144.1 | 204.5 | 1.8 | 64.86 | 65,754 |
| | Control | 4,953 | 134.8 | 193.6 | 1.5 | 155.72 | 99,888 |

The selected renderer spent an extra 0.3 ms submitting the median frame and took 6.4% and 6.9% longer at the median including the readback. Its sampled heap peak fell 45.3% and 58.4%. The sampled moving frames matched exactly in both comparisons, with only 16 changed pixels across each set of stills. There is a measurable resource gain and a software-rendering tradeoff. A hardware GPU comparison is still needed.

**Last isolation check.** Two further SwiftShader trials turned off only the mesh-region checks and retained the new cache, allocation and lighting paths. Median time was [134.3 ms](checks/release/quiet/all.json) and [131.5 ms](checks/release/quiet-reverse/all.json). The respective p95 values were 199.1 and 207.7 ms. Geometry returned to 99,888 triangles. The median did not improve consistently against the combined build and both p95s increased. We kept the combined path. To repeat this test on a separate copy, add `!software &&` before the sampler condition at the sole call to prepareChunks in the room builder, and load this copy with the lab harness.

## How it works

- **Visibility.** Preserve the baked vertex stream in place. Test bounds in groups of 32 triangles against camera, door and mirror visibility. Compact only the index ranges that change, with separate handling of fine trim. Keep the original triangle order. [The visibility test](../tests/visibility.js) compares a reference index stream with the compacted data and simulated uploads, including reflected views.
- **Streaming.** Reuse typed staging arrays. Discard oversized scratch allocations after construction. Keep at most nine built rooms under normal use or six when the device reports 4 GB or less. Visible neighbors take priority. Two optional destinations can prefetch their maps. Eviction disposes owned materials, textures, geometry and instance buffers while preserving the shared chair mesh. [Cache regressions](../tests/geometry-cache.js) rebuild rooms and verify signatures, lighting and release behavior.
- **Failure handling.** With the main light field missing and the ambient map stalled, an eviction originally kept eight sampled detached room groups alive until the download ended. The fallback request now has explicit cancellation on eviction and a seven-second deadline covering response headers and body. In the repeat, 12 of 18 requests were cancelled, six cached rooms remained active and zero evicted groups remained in the sample.
- **Architecture.** Shared rank, result and board-coordinate helpers replace duplicate conversions. Both ends use the same legal arrival calculation. The deployment step discovers browser modules instead of maintaining another list. Source art, capture tools and load generators stay outside the browser bundle.

## Whole-house check

The [21-room sweep](checks/release/sweep.json) measured 504 turn intervals. Median was 133 ms, p95 was 433 ms and the longest interval was 3,533 ms. Settled views reached 157 draws and 440,982 triangles. The peak samples included 87 textures, 202 geometries and 77 MiB of JavaScript heap. The separate room-cache inspection counted about 43.3 MiB in retained geometry arrays, index buffers and visibility data. These numbers describe different populations and should not be added together. GPU resident bytes and physical GPU utilization were unavailable.

The [ten large views](checks/release/ultra.json) use true 3840 × 2160 buffers and internal half-float HDR. [One initial Clock Court capture](checks/release/ultra-first.json) used fallback occlusion under contention. The [separate repeat](checks/release/ultra-repeat.json) loaded the colour bake. Both logs are preserved. These are still captures from the engine. The GPU target is 8.33 ms per frame and the machine misses it substantially. The [standalone effects fixture](EFFECTS.md) tests how batching behaves under dynamic lights, debris and particles. It has its own timer-query and process CPU measurements.

## Repeat

Run from a development copy with Node 24, Chromium and the locked dependencies. Use a disposable server with no real profiles. Each browser session creates a test guest.

```sh
npm ci
PORT=3100 VESPER_SAVE=/tmp/vesper-measure.sqlite npm start
```

In another shell use the bundled, compressed pre-experiment control in tests/fixtures. Its source hash matches the control profiles. To compare a different version, set LAB to a directory with its world.js copied as control.js. Both modules must export the same world API.

```sh
export PORT=3100 SHOTS="$PWD/captures/compare"
SAMPLES=18 npm run render-lab -- control release
npm run render-compare -- release
SHOTS="$PWD/captures/sweep" npm run sweep
REQUIRE_GI=1 WIDTH=3840 SHOTS="$PWD/captures/ultra" npm run palace -- arena lounge dorm kitchen council library approach organ clock mint
npm run check:engine
```

Run the pair in both orders on a quiet target device before making a hardware recommendation. Keep the browser version, output resolution, settings, room order and warm-up fixed. Retain the raw distributions. Changing the motion resolution can be more visible than a faster shader.
