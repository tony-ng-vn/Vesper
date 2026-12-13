# Measure a visit and a crowded house

Run from this checkout with Node 24, Chromium and `npm ci`. Use `CHROME` if your executable isn't /usr/bin/chromium. Choose a clean output folder for each experiment. `SOURCE_DIR` can point to another local checkout with its own installed dependencies, including the unmodified comparison release. Run the same harness against both builds.

```sh
# Start with a smoke test
RESULTS=captures/smoke node bench/party.mjs 2
RESULTS=captures/smoke CAPTURE=1 node bench/visit.mjs fallback
# Run for both SOURCE_DIR=/path/to/before and SOURCE_DIR=/path/to/after
export SOURCE_DIR=/path/to/before RESULTS=captures/before REPEAT=3
node bench/visit.mjs desktop phone rooms fallback gardens
node bench/party.mjs 2 8 20
WALK_STEPS=4 node bench/party.mjs 100
PARTY_GAME=memory WALK_STEPS=4 WALK_MS=140 node bench/party.mjs 100
# After the second set
node bench/compare.mjs captures/before captures/after
```

Each sample launches a new local server on a fresh port with a disposable SQLite store and a new browser context or fresh sockets. No remote server argument is accepted. A counting relay measures actual TCP **payload bytes**, both directions. This includes HTTP headers, conditional requests, polling, transport upgrades and WebSocket frames. It excludes IP/TCP headers, retransmissions and TLS. Measurements begin at the first connection through the relay and end after the last measured interaction, before teardown. The relay never writes payloads. Per-request sizes from Chromium and WebSocket payload sizes aid attribution. They are **not** added to relay totals. Browser caching, video range requests, retries and idle heartbeats can affect individual samples.

## Browser

Desktop and touch-emulated phone visitors use WebGL in Chromium with SwiftShader. Rooms uses the explicit accessible room view. Fallback disables WebGL at launch. They search the journal, visit the map, sit down, play and seek a lesson, complete seven rounds against the dealer, compare a decision, reload and reopen the private review. Gardens follows a different route to the Orangery and should be compared separately. A failed assertion, failed HTTP response or uncaught page exception fails the run.

- `ready` marks when the loading screen is hidden. `interactive` also waits for a real room target or visible canvas and two animation frames. Operation durations run from input to an observable outcome plus two frames. They include browser automation and frame scheduling overhead. They are not CPU times.
- Frame intervals above 20 ms, long tasks, Event Timing entries, connection events and network requests are retained. Browsers only report long tasks from 50 ms. Use `PROFILE=1` for sampled startup CPU leaves in a separate diagnostic pass. `START_ONLY=1` skips interactions. `CAPTURE=1` saves gameplay images for the first repetition. `DEBUG_VISIT=1` logs checkpoints.
- `RTT=40 MBPS=6` requests CDP network emulation with 40 ms latency, 6 Mbit/s down and 3 up. It is a browser model. Use the relay for actual volume. `PREVIEW=1` selects the ephemeral receipt mode with a random per-run key.
- These results describe this machine and a specific Chromium version. Phone emulation does not measure an actual mobile GPU. Repeat on target devices before setting a shipping frame-rate budget.

## Multiplayer

Use even group sizes from 2 through 200. Each guest opens its own WebSocket. Everyone moves together at `WALK_MS=100` intervals for `WALK_STEPS=24` unless overridden. The test checks every final position and direction on every client. For intermediate observations a neighbor times the newest matching update. The count is shown because a congested connection or server coalescing can skip intermediate states.

Half the guests then host private tables, whisper and invite their partners. The default Crown & Ash run plays seven rounds with a reconnect during the first sealed choice. Assertions cover invitation isolation, hidden responses, rejoining, scores, progression, owner-specific decision history and a cross-table access denial. `LEGACY=1` forces the original client protocol. No simulated player communicates with a deployed game.

Set `PARTY_GAME=memory` to approach Afterimage in the Card Salon. Each pair plays five rounds covering disjoint, overlapping and identical choices. The run reconnects one guest after sealing and verifies that the 100 guests at 50 tables produce 500 decisions in their private reviews. Check `privateTurns` separately from `responses`. Only builds where the dealer handles turnover have that extra round trip. Files use the prefix `party-memory-`. Compare `phases.play` to isolate gameplay from differences in how the server batches movement.

The first 100-guest reference at a63314a used four movements each to bound the total cost. It transferred 1,137,181,077 bytes through the relay. The walking phase alone was 753,049,930 bytes, followed by private table formation at 208,865,556 bytes. The same workload included all 700 decisions and the rejoin. Keep that step count identical when comparing. Smaller 24-step reference runs had median totals over three runs of 186,195 bytes at two guests, 3,367,134 at eight and 44,981,091 at twenty.

## Interpretation

Compare medians of independent runs under the same conditions. Alternate the order on an idle machine for timing. The comparison tool checks core scenario settings, sizes and browser versions, and rejects recorded failures. Keep timing, profiling and screenshot campaigns separate. Report each workload with its own denominator, including any regressions. Do not extrapolate a reduction in multiplayer traffic to a single cold visit.

## Alternate the samples

For example, from this checkout run the following command against two local installations with dependencies.

```sh
RESULTS=captures/paired REPEAT=3 node bench/pairs.mjs ../original ../revised desktop phone fallback rooms gardens
```

The result directory must be empty. Each paired measurement uses the same browser build, route and network settings. The first build alternates on successive runs of a profile. Browser, guest, local port and database are new for each run. A warm reload stays within that browser. Preserve pairs.json along with both subdirectories. A dirty revision or an unversioned source directory needs a separate record of the exact input. The tool times a new server startup only incidentally, before the measured network connection.

For each timed input, the guest page records elapsed time to the next animation callback, the first callback where the expected DOM state exists and the following callback. For example, a journal search must reduce the number of listings while retaining the Crown result. A card must leave the hand and a video must advance its media clock. These checks use DOM presence, without forcing synchronous layout. The independent controller still waits for visibility or disappearance and two more frames. Neither callback measures physical display refresh. On startup, firstRoomTarget and firstWorldTarget describe the first post-reveal animation callbacks with room controls or the visible 3D surface and its location name respectively. They can differ on a slow machine. The external interactive time also checks the actual expected table or location.

## First seat after a restart

Use `REPEAT=10 node bench/boot.mjs /path/to/earlier .` with an installed
Node 24 game at each path. Each arm gets a temporary copy of the server,
the same start sequence and a separate cache. Alternating order controls
for the first and second positions. Each run times listening, a real guest
state, the page, the five arrival assets, then every packed asset, in ms
from initial launch. A second launch reuses that arm’s packed files. The
script checks byte identity, HEAD and ranges. A Linux host also reports
process ticks for the server, including packing threads. Use `getconf CLK_TCK`
for the number of ticks per second. Compare wall and CPU separately.
These are local server and transport timings. Browser readiness is measured
by the separate visit suite.

## Compare five ways to enter the house

Install with `npm ci`. The normal server serves live source modules for development. `npm run start:packed` builds a fixed snapshot in memory once at startup. Restart that host after source changes. Set `VESPER_PACKED=1` for the same path in a disposable benchmark. The Vercel staging build always packs its browser modules. Both paths need the pinned esbuild development dependency at build time.

```sh
RESULTS=captures/entry REPEAT=5 RTT=55 MBPS=10 node bench/client-lab.mjs
node bench/compare.mjs captures/entry/native captures/entry/shared
```

The lab rotates native modules, split code alone, a hint for the entry file, hints for shared entry imports, and both kinds of hint. Each policy takes each position once every five rounds. Use the same machine and keep the CPU load stable. These are Chromium phone visits with WebGL disabled, a controlled connection, and a second load in each browser. They stop after arrival and measure from navigation, excluding server boot. The lab places a disposable copy of the server in a temporary directory and removes it on completion.

For a complete match and review, run `RESULTS=captures/full VESPER_PACKED=1 node bench/visit.mjs desktop`. Keep instrumentation that imports the original scene modules directly on the source server. In a packed game the live world is in a separate, lazily requested file. After a rollout an old tab can refer to retired file names. Reload when play is saved. The server never forces a reload mid-turn.
