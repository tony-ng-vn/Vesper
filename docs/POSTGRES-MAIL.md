# Cross-worker delivery on PostgreSQL

The normal polling path remains available on every installation. A direct database connection can also wake the other worker as soon as a private message or game update commits. This is useful when a waiting player has no outgoing commands and would otherwise wait for the next 125 ms poll.

## Enable the optional wakeup

Use `VESPER_PG_WAKE=1` on each worker only with **persistent PostgreSQL sessions** and a role permitted to use `LISTEN` and `pg_notify`. Leave it unset with transaction-pooling or statement-pooling proxies, stateless connections and providers that disallow session notifications. The default is off. The setting has no effect on SQLite.

The worker listens on its own random channel using the existing database client. At most one empty notification goes to each destination worker per batch. A committed row in the existing outbox still carries the actual message and the exact recipient. A lost hint carries no player data and the next poll can claim the row. A notification failure disables hints for that worker and logs a warning. Removing the setting and restarting restores the ordinary schedule without rewriting saves.

The notification query costs another database round trip after sending a batch to peers. Measure both turn latency and database load on the intended service. A single-server house or a busy service with long database round trips may see little benefit. Walking updates stay on the existing coalescing interval.

## Verification

Run these checks using local PostgreSQL binaries. Each invocation creates a disposable database and local testing workers.

```sh
bash tests/storage-check.sh checks
VESPER_PG_WAKE=1 bash tests/storage-check.sh checks
VESPER_PG_WAKE=1 bash tests/storage-check.sh twelve
```

The checks exercise interleaved private recipients, replaced sockets, a crashed worker's lease, private reviews and reconnections. Repeat the same delivery tests on any session-aware provider before enabling this option there.

## When to leave wake-ups off

In a local two-worker comparison with 100 connected guests, the packed house
with polling served competition decisions in 81 ms at the median and 188 ms
at p95. With notifications those times rose to 105 and 247 ms, and worker CPU
per decision rose 17%. A separate quiet test with two active guests and two
observers delivered whispers in 6.4 ms instead of 63.5 ms at the median. These
are workload measurements on shared hardware. Measure your own mix before
enabling notifications. The default is polling.
