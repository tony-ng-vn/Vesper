# Measuring durable multiplayer delivery

Use the disposable loopback fixtures with Node 24 and a local PostgreSQL installation. The PG wrapper runs as an ordinary user, creates a private cluster on a Unix socket with no TCP listener, and removes that cluster when the command exits. Leave production data and credentials out of this process. Set `PG_BINDIR` to the directory containing `initdb` and `pg_ctl` if `pg_config` is unavailable.

## Reproduce

From a clean checkout with dependencies installed, run the following.

```sh
node --test --test-concurrency=1 tests/storage-frames.test.js tests/store.test.js tests/storage-inflight.test.js tests/stream.test.js
bash tests/storage-check.sh twelve
VESPER_WALL_CLOCK=1 VESPER_QUIET_CLOCK=1 bash tests/storage-check.sh checks
STORAGE_WIRE=1 STORAGE_SQLITE=1 STORAGE_WALK=1 STORAGE_RECOVER=1 node tests/storage-rooms.js 100
STORAGE_WIRE=1 STORAGE_RECOVER=1 bash tests/storage-check.sh rooms 100
RESULTS=captures/native node bench/season-party.mjs
STORAGE_PROFILE=1 RESULTS=captures/sqlite node bench/season-party.mjs
RESULTS=captures/postgres bash tests/storage-check.sh profile
```

Set `SOURCE_DIR` for the same fixture to select a different local checkout. For mixed PostgreSQL builds, supply both local directories after the 100 in the rooms command. Only combine compatible saved-state versions. A test with a prior transport version does not establish compatibility with older rules or season formats.

For a matched-input comparison, use two local checkouts with the same wire codec, same rules and different SQLite queues.

```sh
node bench/storage-frames.mjs ../baseline .
```

This command captures one complete twelve-seat programme from each edition. It plays those frames through each queue in forward then reverse implementation order. It aborts if the SHA-256 digest of the serialized recipient index, event name and payload stream differs anywhere. The input frames stay in memory. This measures delivery work before actual networking and disk I/O. The number of actions can vary across fresh runs.

## Guarantees

The SQLite writer projects state in a per-connection capture function. It copies the smaller projected payload before the next mutation, holds every event and replacement disconnect in order, and releases them after the durable revision. A write failure discards the queue and makes it terminal. A roster is an immutable public snapshot. Legacy clients still receive full state. Database-free previews and injected callbacks retain their existing scheduling.

The PostgreSQL worker can take an ordered prefix of commands already waiting when the house lock arrives. It never waits to fill the batch. Extra work can fill at most 128 total slots, and remaining urgent work wakes the next transaction. Ownership, turn, timeout, archive and receipt validation still happen against the locked revision. The writer waits for COMMIT before delivering anything.

Private state forwarded through PostgreSQL can preserve the dealer's object key order in a JSON string inside the existing JSONB outbox. The receiving worker advertises support only on its own server-generated socket lease. A worker that receives an ordinary array keeps the original decode path. Old writers can omit the marker and old recipients get arrays. Other event types, roster routing and lookup ownership are unchanged. This avoids re-sending a private hand when only the profile changed and a remote worker produced that update.

## Reading the reports

- `storage-delta-replay.json` reports the matched event streams and process CPU. The JSON round-trip variants are experimental controls. Only complete table-list replacements enter the diagnostic `scores` count. No intermediate state was discarded.
- `storage-delta-seasons.json` contains full-season loopback measurements and per-worker probes. The default exercise admits 100 synthetic guests, seats 96 at eight independent programmes and leaves four to observe public presence. It checks a repeated action every 17 decisions, final rewards, owner reviews, foreign denial and idle traffic.
- `storage-delta-tables.json` covers 50 simultaneous invitations and seven rounds per pair, movement, reconnect after killing the fixture workers and owner-only history checks. These acknowledgement times include waiting for the other seat.
- Season traffic includes transport framing, measured at the transparent loopback relay. Probes measure sender bytes on the PostgreSQL stream. `write.bytes` includes the house update and any co-sent remote events. `received.lock.bytes` is incoming lock-query data. SQLite write sizes are revision payload bytes. The encode and decode size counters describe JavaScript string lengths. Times are milliseconds. Process RSS is sampled at exit. Transaction and sub-operation times overlap.
- These are local functional and performance fixtures on a shared logical CPU. CPU competition, scheduling, the random deals, reconnect timing and instrumentation affect wall times. Compare normalized transfer sizes and repeated matched-input CPU samples before drawing conclusions from latency. These reports do not measure internet transport, a managed database, browser rendering or a host's player limit.

## Local observations from 12 December 2026

The reference source was `1c5ad45`. The focused patches leave game rules, schemas and receipt formats unchanged. Source fingerprints are retained in the JSON reports. The clock samples and network sizes come from separate runs. Decimal MB is used below.

**Matched SQLite delivery.** Each pair processed the same in-memory state and presence tapes once in each implementation order. The figures include serialization and digest work.

| Codec | Identical deliveries | Serialized bytes | Original queue CPU ms | Projected queue CPU ms |
| --- | ---: | ---: | ---: | ---: |
| Wire 5 | 14,149 | 8,957,162 | 2,055 / 2,096 | 1,093 / 792 |
| Wire 6 scoreboard | 14,460 | 6,293,748 | 1,165 / 1,257 | 586 / 505 |
| Wire 6 scoreboard, hand and profile | 14,136 | 4,980,179 | 2,234 / 1,516 | 771 / 756 |

The instrumented SQLite baseline spent 16.4 cumulative wall seconds in copying state and 5.6 in database transactions. Of 277 transactions, 89 exceeded 20 ms. The uninstrumented 100-guest comparison ran original, projected, projected, original. The respective end-to-end turn p50/p95 figures in ms were 361/1,748, 309/642, 137/424 and 219/748. A separate earlier original run reached 108/322. Host contention affected these times substantially. The matched process CPU results are stronger evidence for the queue change.

**Two-worker PostgreSQL.** The six rows below use the same loopback harness. PG writes count revision changes. Competition traffic excludes admission, invitations and archive retrieval.

| Server variant | Actions | PG writes | PG update stream MB | Competition MB | Turn p50/p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original wire 5 | 4,049 | 637 | 285.46 | 52.74 | 580 / 1,107 |
| Fill already-held lock, wire 5 | 4,008 | 384 | 195.48 | 50.41 | 624 / 1,276 |
| Plus ordered state, wire 5 | 4,030 | 404 | 216.80 | 27.15 | 226 / 442 |
| Lock fill, wire 6 field codec | 4,035 | 404 | 209.10 | 40.32 | 377 / 1,009 |
| Plus ordered state, wire 6 field codec | 4,038 | 401 | 208.43 | 15.83 | 536 / 1,357 |
| Deep-equality control, wire 6 field codec | 4,036 | 409 | 218.70 | 15.74 | 401 / 1,044 |

Lock filling cut revision writes and transfer. The separate baseline had 613 writes and 273.92 MB of update traffic for the same action count as the 384-write run. Ordered wire 6 reduced competition traffic per action from 9,992 to 3,921 bytes. A change in object field order alone was enough to trigger a redundant hand delivery in the regression fixture. The original outbox failed that fixture, both ordered builds passed. These measurements support the byte savings. No repeatable reduction in live PG latency was established.

The ordered wire 6 run still had 380 row-lock queries and 394 update queries over 20 ms across both workers. One locked house and the full JSON revision remain scaling limits. The probe includes local scheduling, transaction contention and remote delivery. The optional binary splice and deep-equality experiments are separate controls. The shipped approach avoids extra per-field parsing on the common codec.

**Matched order control.** A local treatment alternated JSONB-style key order on every other private state per connection. The client reconstructed the full projected views across all treatments. On a 4,887-frame programme, plain ordered serialization produced 1,694,758 bytes and took a median 90.5 ms of process CPU across four passes. Alternating key order produced 10,803,275 bytes and took 148.5 ms. Adding a same-length deep-equality fallback recovered 1,694,758 bytes at 368.5 ms. This isolated test measures the codec and does not include PostgreSQL parsing or database I/O.

**Recovery.** The SQLite build, a pair of upgraded PG workers and a mixed PG pair each completed 50 private games with 700 accepted choices, 1,600 movement requests and 100 reconnected seats after the fixture workers were killed. Each guest saw one settlement and their own review. Foreign lookups returned no rows. The mixed transport test used compatible rules on both sides. It gives no permission to mix releases that use incompatible programmes. A separate two-worker wire 6 run retained 12 credentials, a sealed rank and a private contract over 11 stages, 34 tables and 572 accepted decisions.

The data files use `original` for the initial queue and PG writer, `transport` for the projected SQLite writer, `pg-gather` for PG lock filling, `pg-ordered` for lock filling plus order preservation and `field` for the wire 6 field codec. `field-plainpg` keeps the original outbox with lock filling. `field-equalpg` adds the equality control there. `pg-delta` is an experimental binary replacement of just the changed middle of a JSON document and was excluded from the production recommendation.

**Validation.** The final field combination passed 35 focused tests, one complete two-worker programme test and 42 durability checks. The latter included an actual 90-second renewal and process outage, 24-second presence lease expiry and a separate quiet-table renewal where both seats received the timeout 100 ms after the original deadline. The unchanged-hand checks on wires 5 and 6 were also run independently, with the field check repeated in the durability suite. The wrappers stopped the temporary clusters at exit.
