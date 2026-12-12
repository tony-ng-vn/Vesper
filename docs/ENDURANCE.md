# Testing a busy house across restarts

Run these commands from the project root with the Node dependencies installed.
The PostgreSQL helper needs an unprivileged account and local PostgreSQL binaries.
Set `PG_BINDIR` when `pg_config` cannot find them. Give each output file a new
name. The harness takes no public URL, creates new local guests and saves, and
prints aggregate counters without identifiers or game actions.

```sh
unset DATABASE_URL TEST_DATABASE_URL
bash tests/storage-check.sh checks
SOAK_VIRTUAL_DAYS=7 STORAGE_SQLITE=1 node tests/storage-soak.js > calendar-sqlite.ndjson
SOAK_VIRTUAL_DAYS=7 bash tests/storage-check.sh soak > calendar-pg.ndjson
node tests/storage-soak-report.js < calendar-pg.ndjson
SOAK_SECONDS=14400 SOAK_PERIOD=120 bash tests/storage-check.sh soak > real.ndjson
node tests/storage-soak-report.js < real.ndjson
```

For live progress use `node tests/storage-soak-report.js --partial < real.ndjson`.
A partial summary cannot establish completion. The worker samples measure the
test processes only. Compare heaps after warmup and confirm suspected leaks
with allocation snapshots. The data counters exclude media and lower protocol
layers. They should not be compared directly to an end-to-end traffic trace.

## What a passing run establishes

By default 100 guests play at 50 private tables. The harness checks stale and
duplicate submissions, owner-only review access, roster and movement convergence,
disconnections and deadlines. Calendar mode advances the test clock a day at a
time, kills the isolated workers and reconnects everyone from storage after
each jump. Real-time mode waits for the actual deadlines. It does not add days.

On the branch based on `fbef80a`, all 39 checks in the PostgreSQL helper passed.
The two seven-day calendar tests each finished 350 matches with 4,900 accepted
decisions. Each observed 700 reopens, 700 owner reviews, 700 rejected foreign
reads, 357 duplicate and 350 stale submissions, seven recovered timeouts and
zero unexpected disconnects. These are local synthetic sessions. They do not
establish seven days of uptime or the latency of a hosted service.
