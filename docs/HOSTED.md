# Hosting Vesper and testing reconnects

These results describe earlier protocol trials through wire version 4. The [aggregate data](checks/hosting.json) records the source fingerprints and trial configurations. Rerun the checks on the current build before budgeting a deployment.

## What survives

Use PostgreSQL for a room where people meet. A preview without a database gives one function instance a temporary house. Its encrypted checkpoint can carry an individual profile, independent practice game, solo season and bounded unconfirmed review data. It cannot reunite two guests routed to different instances or recover an interrupted private match after that instance disappears.

In the tests below all 100 synthetic guests regained their identities after the workers were killed and replaced. PostgreSQL recovered all 50 private games. The guest who had sealed a rank in Crown & Ash still saw it and the opponent could not. The database-free preview recovered **zero of those 50 games**, even with the same encryption key. Both modes recovered all 50 matches when only the sockets were renewed and the original worker or workers stayed alive.

## Deployment checks

- Run the build from the project root with Node 24 and dependencies installed. Use `node scripts/vercel.js` to generate `dist`. The build assembles an independent tree first. Routine rebuilds retire obsolete, unmodified output. If an earlier output has no ownership fingerprint, contains extra files or has been edited, the build preserves it under `.vesper-build-*/previous` and reports that directory. Keep private files outside the source media folders. New media formats and paths need an entry in the build's media list.
- Run one build per checkout. Publish the finished `dist` and serve `api/house.js` as a separate Node endpoint. Keep `server/preview.js`, the source tree, secrets, saves and preserved directories out of the static site. Replacing an existing directory takes two same-filesystem renames, so build away from an actively served directory.
- The web host must accept a same-origin WebSocket upgrade on `/api/house` without a trailing slash, pass the actual Origin and host, and keep the Node process alive for the connection. A successful HTTP GET only reports the configured storage. Verify an actual HTTP 101 upgrade, private join from a second browser profile, and return across multiple renewal cycles on the chosen host. The local results below do **not** certify provider support. If the target rejects upgrades or freezes the connection, deploy the complete application via `npm start` on a long-lived Node host with a WebSocket-capable reverse proxy. Serve its matching client from the same origin.
- Configure a private `DATABASE_URL` on the server, use encrypted connections in the same region, maintain backups and rehearse restores. The worker needs access to create and maintain the house, record and outbox tables. Budget for one database connection per active worker plus admin and migration headroom. Two workers handling 100 clients is a different load from 100 workers with one client each. A connected worker checks its inbox roughly eight times per second, even with no moves. House writes serialize behind a row lock. Lease expiry is 24 seconds. Expired outbox rows are eligible for removal after 60 seconds on the next sweep.
- For database-free demonstrations use a private, stable `VESPER_SAVE_KEY` of 32 random bytes encoded as 64 hex characters. Without it the Vercel build generates a private per-deployment key. Changing it invalidates older receipts. A client can replay an old valid checkpoint. Do not use those receipts as authoritative competitive records. The payload ceiling is 60,000 encoded characters and only bounded unconfirmed reviews fit. Keep guest tokens, envelopes and private histories out of logs and bug reports. Browser-only reviews and identity can disappear when site data is cleared.

## What changed

The hosted client schedules a renewal 38 to just under 47 seconds after connecting, leaving headroom under the configured 60-second limit. When the same owner, seat, live match and game table return, the client may request the last chair once. The server grants it only if available and can substitute a free chair at the same table. A manual stand, walking away, rooms-only mode, an ended game and a season transition suppress this request. Disconnecting still releases occupancy immediately. A test with another guest taking the chair verifies that the returning guest cannot displace them.

Reconnecting with no restoration logic recovered **0 of 100** chairs in both stores. Restoration recovered **100 of 100**. A private match seat and the physical chair are separate. The cold restart test checks identity and match continuity only.

The browser installs rule descriptions synchronously. A fresh page receives all 61 public descriptions in a compact book. Only the open page remembers its SHA-256 edition. A matching edition omits the book on the next connection. A different edition refreshes all entries, including removals. Legacy clients still receive the plain catalogue. Each connection still gets a fresh owner-specific state and public roster. The optional hint cannot choose an identity or match. With empty room chat, the welcome event was **22,781 bytes** for a legacy client, **15,468 bytes** for a fresh compact client and **84 bytes** on a matching renewal. Room chat still travels in the welcome.

In the preview, an identical owner token and identical serialized save can reuse their authenticated envelope. A change uses fresh encryption. The instance retains at most 128 ciphertexts with their fingerprints. Under the same v3 stream, redundant receipt bytes fell from 25,512 to zero during seating, 51,024 to zero during gestures and expiry, and 499 to zero for a private human commitment. A reconnect still receives a full receipt. No transport-level compression was enabled for messages carrying guest credentials.

## Measurements

Each row is a separate local run with 100 real Socket.IO clients using synthetic profiles in 50 private games. Preview uses one worker. PostgreSQL uses two, and each renewed connection moves to the other worker. Numbers are decimal MB received across the clients, including WebSocket setup and framing, excluding browser assets and TLS. The rows count renewal through reacquisition of all chairs.

| Schedule and client | Preview | PostgreSQL |
|---|---:|---:|
| Simultaneous disconnect, v2, explicit reseating | 15.23 | 24.90 |
| Simultaneous disconnect, v4 plain catalogue | 4.47 | 4.45 |
| Simultaneous disconnect, v4 compact catalogue | 2.20 | 2.19 |
| Seeded nine-second replay, v3 plain catalogue | 38.56 | 25.86 |
| Same replay, v4 grouped roster edits | 6.46 | 6.69 |
| Same replay, v4 grouped edits and compact catalogue | 4.23 | 4.29 |
| Full renewal timer, v4 grouped edits and compact catalogue | 4.07 | 4.17 |

In a same-build comparison on the simultaneous schedule, the first admission of 100 guests fell from 4.06 to 3.33 MB in preview and from 4.04 to 3.31 MB in PostgreSQL. First admission includes empty-room handshakes, identities and roster growth. The public catalogue is the only change in that comparison. The grouped roster and receipt changes have their own controls in [the aggregate measurements](checks/hosting.json).

Latency varies with host contention. In the full compact run p95 time from disconnect to first state was 966 ms in preview and 735 ms in PostgreSQL. Time to a confirmed chair was 1,320 and 1,028 ms. Replaying just the same timer offsets measured 218 and 431 ms to state and 257 and 711 ms to a chair. The full cold restart phase ranged from 1.13 to 9.12 seconds across the six compact runs. Each trial had zero unexpected disconnects, verified distinct ownership, rejected a mismatched Origin and checked a hidden commitment across warm reconnect. These are local measurements on a shared CPU, with no claim of a service latency guarantee.

## Reproduce

Use a development checkout with `npm ci`. The PostgreSQL helper needs an unprivileged account, a local PostgreSQL installation and an absolute, short, writable temporary directory. It starts a fresh Unix-socket-only cluster and stops it at the end. Set `PG_BINDIR` if `pg_config` does not find its bin directory. Do not provide a live database URL.

```sh
node --test tests/catalog.test.js tests/renewal.test.js tests/stream.test.js
HOST_SCHEDULE=1 node tests/hosted-sockets.js 100 > preview.json
HOST_SCHEDULE=1 bash tests/storage-check.sh hosted 100 > postgres.json
HOST_CATALOG=0 node tests/hosted-sockets.js 100 > plain.json
HOST_RESEAT=0 HOST_SCHEDULE=replay node tests/hosted-sockets.js 100 > released.json
```

The default burst closes all sockets, waits 325 ms and reopens in groups of ten. Scheduled runs use a fixed set of timer offsets and a 180 ms reopening delay. The replay removes the common 38-second wait and keeps the nine-second spread. The client deliberately clears its in-page catalogue when testing cold restart. The worker runs a private copy of the actual `api/house.js` with a disposable random key, using a loopback port. The harness exercises the browser protocol and recovery helper directly. It does not measure UI rendering, browser throttling, public network delay or a live hosting provider.

## Interrupted deadlines

A separate six-client run used two Crown & Ash tables, one waiting guest and one guest whose inbound socket was paused through a heartbeat timeout. Both servers kept their real 90-second clocks. In the first game, a sealed rank was accepted but its acknowledgment was withheld. The owner renewed against a stale local state, found another guest in the previous chair, and successfully requested a different chair at the same table. A later stand with its acknowledgment withheld kept the guest standing on return.

For the opponent, the renewed socket held the entire welcome and initial state across the original deadline. On delivery, that first state still reported a playable hand. Two copies of the stale action and a concession arrived too late to change the result. At the other table, the second guest submitted in time but received acknowledgment past the old deadline. Two stale submissions could not spend a second rank or shorten the new round. The owner reviews contained exactly one, zero, one and one moves. The waiting guest received no private review.

| Observation | Preview | Two-worker PostgreSQL |
|---|---:|---:|
| Paused client disconnected for missed heartbeat after | 44.73 s | 44.41 s |
| Age of delayed first playable state on receipt | 8.09 s | 7.88 s |
| Stale command sent past the deadline | 556 ms | 496 ms |
| Unexpected disconnects | 0 | 0 |

The fast test runs all 24 orders of transport replacement, disconnect, timer tick and action delivery at four offsets from expiry. A stale replay follows each of these 96 schedules. See [the interruption results](checks/hosting-interruptions.json). The socket test isolates delivery delays. It does not pause a renderer or certify a real user's GPU.

```sh
node --test tests/renewal-deadline.test.js
HOST_INTERRUPTS=1 node tests/hosted-sockets.js
HOST_INTERRUPTS=1 bash tests/storage-check.sh hosted
```
