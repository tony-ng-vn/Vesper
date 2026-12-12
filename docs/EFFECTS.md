# Clockwork arena

[Open the current 200-toy comparison](checks/FX-200/index.html) · [Revised data](checks/FX-200/metrics.json) · [Revised CSV](checks/FX-200/frames.csv) · [Baseline data](checks/FX-200/before.json) · [Baseline CSV](checks/FX-200/before.csv)

**Neither renderer reached 120 or 240 Hz here.** All 384 frames missed both the 8.33 ms and 4.17 ms deadlines. The fastest completed frame took 158.16 ms. This machine uses ANGLE SwiftShader on a shared CPU. The timings describe this isolated toy study only. No effects are added to the playable house. A physical GPU and high-refresh display are still untested.

## Current 200-toy study

The same 1,600 moving parts, 4,800 sparks, 200 local lights, shadows, floor and camera run in both versions. The revision shares a single pose stream across all six batches and their shadows. The pooled renderer now uploads two dynamic buffers per frame, down from eight. Its dynamic attribute traffic falls from 160,000 to 108,800 bytes, a 32% reduction. One extra instrumented draw after timing verifies the actual calls and byte counts. Both renderers also omit 16,800 triangles enclosed inside their rigid parts. That brings the scene to 163,602 triangles. All 24 saved JPEGs matched the corresponding 2.4 image hashes exactly.
An [independent comparison of raw RGBA pixels](checks/FX-200/pixel-checks.json) found zero differences across 13 frames at 960 × 540, three frames at 1920 × 1080 and three frames at 3840 × 2160. The larger buffers were visual checks only.

Each version ran twice in fresh Chromium sessions, reversing basic and pooled order. We ran the original, then both revised sessions, then the original again. Each case used a true 960 × 540 buffer with no multisampling, a compile draw, six warm-up frames, 48 completed frames and ten separate browser callback intervals. The launches used two logical CPUs at low priority. All 384 graphics timer queries returned results. The table combines both orders per renderer. The interactive report shows the revised sessions.

| Version | Renderer | Frames | Physics mean ms | Submit mean ms | Graphics mean ms | p50 ms | p95 ms | p99 ms | Serial FPS | Peak JS heap MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | Basic | 96 | 1.01 | 18.07 | 1273.66 | 663.15 | 5124.78 | 8427.93 | 0.77 | 19.18 |
| Original | Pooled | 96 | 0.42 | 1.64 | 762.68 | 449.73 | 3329.88 | 3740.93 | 1.29 | 13.29 |
| Revised | Basic | 96 | 0.29 | 9.23 | 252.17 | 226.40 | 534.20 | 714.02 | 3.71 | 19.41 |
| Revised | Pooled | 96 | 1.31 | 1.43 | 654.65 | 308.59 | 2567.41 | 5108.24 | 1.49 | 13.50 |

**Geometry and upload costs fell. Throughput is inconclusive.** Shared CPU scheduling varied sharply. Pooled throughput was 3.69 and 0.78 FPS in the original sessions and 2.97 and 1.00 FPS in the revised sessions. Software graphics dominated frame time. A hardware run should repeat both orders and inspect both the completion distribution and the unsynchronised callback trace.

A [separate check](checks/FX-200/paired.json) alternated which pooled renderer drew first at each of 24 identical physics ticks. The median time from draw submission through completion was 380.61 ms for the original and 405.69 ms for the revision. The revised renderer finished sooner on 13 ticks. The timer excluded simulation. The main table excludes this supplementary check.

## Reproduce the current report

Run these commands with the project dependencies installed. The test uses a temporary loopback server. Set `CHROME` if the browser is outside `/usr/bin/chromium`.

```sh
node --test tests/effects.test.js
export ADAPTER=software COUNTS=200 FRAMES=48 WARMUP=6 PACED=10 SIZES=960x540
ORDER=pooled,basic SHOTS=captures/pooled-first node tests/effects.js
ORDER=basic,pooled SHOTS=captures/basic-first node tests/effects.js
SHOTS=captures/current node tests/effects-merge.js captures/basic-first captures/pooled-first
unset ADAPTER COUNTS FRAMES WARMUP PACED SIZES
```

## Archived 2.4 results

The original comparison below used different CPU availability and a longer workload. It remains available for visual reference and historical measurements.

[Open the interactive comparison](checks/FX/index.html) · [Raw measurements](checks/FX/metrics.json) · [Per-frame CSV](checks/FX/frames.csv)

This isolated WebGL 2 study releases the parts of 20, 100 or 200 wind-up toy cars at the same instant. Select a row in the comparison to see the assembled models, the release and the scattered parts. The HTML file contains all the stills and both data downloads. It works offline.

### Original measurements

**SwiftShader did not sustain 120 FPS at any load.** The fastest completed frame took 18.66 ms. This cloud machine ran the graphics commands on the CPU with a four-core quota shared with other work. No physical GPU or high-refresh display was tested.

The table combines two independent launches of Chromium. The second reversed renderer order. Both ran at an actual 960 × 540 drawing buffer with no multisampling. After a compile draw and eight warm-up frames per case, each renderer completed 60 measured frames per load and a separate 18-frame callback run. The graphics timer returned all 720 readings.

| Toys | Renderer | CPU submit ms | Graphics ms | Frame p50 ms | Frame p95 ms | Serial FPS | Peak heap MiB |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 20 | Basic | 0.63 | 27.21 | 25.81 | 46.82 | 33.47 | 14.22 |
| 20 | Pooled | 0.41 | 37.07 | 38.03 | 70.12 | 24.93 | 13.67 |
| 100 | Basic | 2.51 | 105.14 | 79.95 | 236.21 | 9.04 | 17.91 |
| 100 | Pooled | 0.52 | 89.36 | 74.91 | 157.90 | 10.82 | 12.87 |
| 200 | Basic | 4.09 | 142.14 | 136.60 | 210.23 | 6.69 | 19.57 |
| 200 | Pooled | 0.54 | 148.97 | 132.91 | 245.62 | 6.54 | 13.74 |

**Batching consistently reduced submission time.** At 200 toys it saved about 87% of that cost. Each 200-toy frame submitted 180,402 triangles and 4,800 points, and the pooled renderer uploaded 160,000 dynamic attribute bytes compared with 108,800 for basic. The graphics work dominated completion time. Physics averaged 0.43 ms and submission 0.54 ms for the pooled 200-toy scene.

**Overall throughput varied by run.** The 100-toy case improved in both orders. At 20 toys, pooled throughput moved from 19.01 to 36.19 FPS between launches. At 200 toys, it moved from 7.74 to 5.66 FPS. Shared CPU contention and the small number of trials limit the conclusions. The results support batching for submission efficiency. They do not establish a universal frame rate benefit.

All 18 paired comparisons of raw pixels matched exactly, and the saved JPEGs matched across both launches. The next useful test is a repeat on the target GPU. If graphics time remains high, compare simpler wheel silhouettes at small projected sizes and fewer overlapping shadow fragments against these same views.

## What runs

| Toys | Rigid parts | Particles | Moving local lights | Basic draws | Pooled draws |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 20 | 160 | 480 | 20 | 182 | 9 |
| 100 | 800 | 2,400 | 100 | 902 | 9 |
| 200 | 1,600 | 4,800 | 200 | 1,802 | 9 |

Each toy has a chassis, cabin, two removable panels and four wheels. The simulation integrates their translation and rotation at 120 fixed steps per simulated second. A spatial grid limits pair checks. Contact uses small spherical cores between parts, oriented boxes or cylinders against the floor and a damped bounce. The particles have separate trajectories and bounce off the ground. These are stylised model physics.

Each vehicle has its own animated light with distance attenuation on its parts and its receiving tile. These local shader lights avoid evaluating every source at every surface. Contact shadows use a shared pass. The models, shaders and seeded simulation were written for this study.

**Basic** uses shared geometry and one draw per moving part. Each toy has a separate point stream. **Pooled** sends six batches of matching parts, one shared particle stream, the floor and the shadows. Both paths reuse the same simulation arrays, lighting and full object counts. The runner checks motion hashes, submitted triangle and point counts, pixel differences at three instants and disposal of geometry and programs.

## Read the timing

- One measured frame advances one simulation tick. The fixed clock keeps the workloads identical even when the machine is slower than 120 FPS. A frame must finish in 8.33 ms to sustain that rate.
- CPU wall time covers the simulation and draw submission. Driver backpressure can appear in submission. The JSON also includes Chromium process CPU deltas in milliseconds. They can exceed elapsed time when several cores work at once.
- The WebGL timer query measures draw commands. The runner collects results asynchronously and rejects disjoint timing runs. CPU and graphics work can overlap. Adding those timers would double count work.
- A one-pixel readback finishes each measured frame. Serial FPS is 1,000 divided by the mean completed frame time in milliseconds. This test deliberately limits queued work. The JSON also gives whole-run throughput including bookkeeping and a separate series of animation callback intervals without readback. Browser callbacks alone cannot establish monitor refresh or presentation latency.
- The CSV lists individual samples. The JSON includes nearest-rank percentiles, JS heap samples, simulation array sizes, dynamic attribute upload bytes, adapter identity, drawing-buffer dimensions and source hashes. Heap samples include the test harness and exclude graphics memory. Before measuring each variant, the runner requests garbage collection in its isolated tab and reserves the same four pixel buffers for comparison. Upload counts exclude uniform traffic.

## Run locally

Use the project dependencies and a Chromium browser. Set `CHROME` to its executable path if it differs from `/usr/bin/chromium`. The test serves a small allowlist of fixture files on a temporary loopback socket. It never opens a guest account, touches a save or adds a Vesper route.

```sh
node --test tests/effects.test.js
node tests/effects.js --live
```

The second command prints a local URL. Open it to select a toy count, switch renderers, resize the buffer, pause, replay or scrub a launch. Stop the local viewer with Ctrl+C. Its on-screen counter measures browser callbacks.

```sh
CHECK=1 ADAPTER=software SHOTS=captures/effects-smoke node tests/effects.js
ADAPTER=software SHOTS=captures/effects node tests/effects.js
ORDER=pooled,basic SIZES=960x540,1920x1080 SHOTS=captures/effects-device node tests/effects.js
```

To compare all three loads on current code, keep the default buffer and workload for two independent browser sessions.

```sh
ADAPTER=software SHOTS=captures/basic-first node tests/effects.js
ADAPTER=software ORDER=pooled,basic SHOTS=captures/pooled-first node tests/effects.js
SHOTS=captures/comparison node tests/effects-merge.js captures/basic-first captures/pooled-first
```

The merger checks the adapter, source hashes, settings, run order and physical state. It combines the raw frame samples into one distribution per load and renderer. Original timing summaries, resource counts and callback traces remain in each entry’s `trials` array. The CSV identifies the trial on each row.

The smoke command compiles both paths on two toys. Setting `ADAPTER=software` forces SwiftShader. Omitting that variable lets the browser choose an adapter. Check the adapter field before drawing conclusions about a physical GPU. `COUNTS`, `FRAMES`, `WARMUP` and `PACED` set loads and sample counts. Each single-run output folder contains JPEGs, an offline report, raw JSON and CSV. The merged report embeds the stills. Performance here applies to this fixture only.
