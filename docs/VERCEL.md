# Hosting Vesper

The static build publishes only browser files, fonts, media and libraries through `scripts/vercel.js`. The Socket.IO endpoint is `/api/house`. Browser WebSockets reconnect after about 43 seconds on the short-lived preview. Every sealed action includes the match and revision so a duplicate submission cannot score twice. Turn timers continue while a guest is away.

## Verify a release

Use Node 24 and a full `npm ci` for the static build. The build uses esbuild to split the public module graph, so a runtime-only install cannot assemble it. In a production staging directory `node scripts/vercel.js` generates `dist`. Keep the private function source, keys, saves and database URL out of that directory.

Check the actual host using a fresh guest. The guest plays a complete private practice match, watches the film counter advance, checks the seven saved decisions after reloading, tries a swap and tests four placements in the Crown lesson. The script checks both source and packed assets, including whether the exercise answer was fetched early. Each run creates a test guest and a practice record. Use a dedicated review deployment.

```sh
GAME_URL="$TEST_DEPLOYMENT" node tests/site-ready.mjs
```

Success requires the public WebSocket as well as ordinary HTTP. Browser tests use the Room view so they also work without a GPU. A visit to a live 3D room is a separate check. If the app was already open during a release, reload after the current game has saved so future lessons use the right chunk names.

## Choose a save policy

| Where | Configuration | Recovery |
|---|---|---|
| Permanent multiplayer deployment | Provide a private Postgres database URL as the server-only environment variable `DATABASE_URL` | All functions use shared players, tables, sealed moves, timers and seasons. |
| Single server on a persistent disk | Run `npm start` without a database URL. Set `VESPER_SAVE` to a private path on the persistent volume. | SQLite commits match and profile updates before delivery. Three checksummed versions are retained. |
| Temporary Vercel preview | No database credentials | The server seals individual browser receipts. These can recover the guest profile, a one-guest waiting table, practice or solo games, and bot-only tournaments on a cold start in the same build. |

**Temporary multiplayer is best effort.** A preview can split players across processes. Invites, active human matches and shared tournament state require the same live instance there. Clearing browser storage loses a guest identity. A new preview URL also gets its own browser storage. Browser receipts are encrypted and authenticated with AES-256-GCM and scoped to the guest token. They cannot be imported into the database modes. A previously valid receipt may be replayed on a fresh preview, so preview scores are unsuitable for ranked rewards.

## Permanent deployment

1. Claim the project with the private link before the temporary deployment expires, or import the source into a Vercel project. Keep the claim link private.
2. Create a dedicated PostgreSQL database with encrypted connections, automatic backups and point-in-time recovery. Use a role allowed to create the three Vesper tables in its own schema. Keep production and testing in separate databases. Store the pooled connection string in the project's production environment as `DATABASE_URL`. Keep credentials out of all browser assets.
3. Redeploy after setting the environment. The first connection creates the state, review and event tables. Use a Node 24 runtime. The CLI flow for a signed-in project is below.
4. Open the game and select the guest portrait. Confirm that Progress reports server saves. Confirm the WebSocket upgrade at `/api/house`. Plain HTTP can return a status page even when no game traffic can pass. Test two browser profiles, a private invitation, a sealed move and a reconnect. Verify the first real backup by restoring into an isolated database and checking match continuity before accepting valuable scores.

```sh
npm ci
npx vercel login
npx vercel link
npx vercel deploy --prod
```

Using a managed database can incur provider charges. Changing storage modes creates a separate house. The preview does not import browser scores into production. The preview builder generates one private key per build. To keep receipts working across updates on a stable origin without Postgres, set `VESPER_SAVE_KEY` to 32 random bytes encoded as 64 hexadecimal characters in the server environment. Never publish this value.

## Upgrading an existing house

**Do not overlap 2.4 workers with builds that write The Twelve.** A 2.4 server expects a playlist when it loads a season. The Twelve uses a scheduled draw instead. A synthetic handoff from this release back to `a63314a` failed while rebuilding the scoreboard. Adding a dummy playlist would also be unsafe. The older scoreboard can copy fields containing private reports. Database locks keep commands in order but cannot make two sets of rules compatible.

1. Record the current build ID, storage mode and restore point. Rehearse on an isolated copy with outbound traffic disabled. In a clean checkout on Node 24, run `npm ci`, `node --test tests/upgrade.test.js` and `npm test`. Where PostgreSQL binaries are available, run `bash tests/storage-check.sh twelve` for a disposable two-worker recovery trial.
2. Let timed tables finish before maintenance. Clock deadlines continue to elapse even when servers are stopped. Pause admissions, drain existing sockets and prevent old workers from returning. Check alternate deployment URLs, background workers and automatic rollbacks. If the provider keeps old functions addressable, use a separate database restored from the final snapshot for the new release and isolate the old deployment.
3. Once writes stop, take a complete, private snapshot. For PostgreSQL include the house, decision records, outbox and sequence state in one consistent backup. For SQLite use the verified backup drill below. Keep the previous build and its snapshot together.
4. Start only the new build against the upgraded house. Keep the same browser origin so existing profiles retain their identity. Reload stale tabs. In the rehearsal, reconnect an existing guest, verify their score, private review and sealed move, and try a new twelve-seat season across two browser profiles. Reopen public access only after checking storage mode and a real socket connection.
5. If a rollback is necessary, drain again. Preserve the newly written state and restore the older snapshot to a fresh destination for the matching older build. Reverting a deployment alone can strand active guests. Restoring an earlier snapshot omits progress made after that snapshot. Prefer a forward repair when guests have already resumed play.

The [upgrade regression](../tests/upgrade.test.js) opens a synthetic three-player 2.4 save with one card already sealed. It tests the original clock, hidden choice, settlement, next stage, personal review and opt-out after SQLite restart. It covers that forward path only. A database-free preview carries receipts in the browser and has no shared restore point. Keep a stable encryption key and use a compatible build for those receipts.

## Operational model

`server/postgres.js` serializes a batch of commands under a row lock, including checks of current seats, match revisions and timeout decisions. Each connected process handles one batch every 125 ms while players are present. It writes remote events to a short-lived outbox keyed by a random connection ID. Connection leases expire after 24 seconds without renewal. Clients receive the result after commit. Following a failed transaction the transport closes and clients reload committed state. Gifts and chat are never automatically repeated. This is sized for a small private house. Before large public use, split state by room or match, use a dedicated pub/sub channel, implement account recovery, apply connection limits and moderation, and benchmark database load and latency.

On a single machine, the default path is `.vesper.json.sqlite`. An old JSON save is imported on first use and left intact. A custom path ending in `.json` gets the same suffix. SQLite uses WAL with full synchronous commits. Position-only updates coalesce on the 120 ms clock. Use one process per SQLite file. Back up using SQLite's online backup operation and keep copies off the host. The retained revisions are for local recovery only. Protect all saves like passwords.

## Verification on disposable test data

```sh
npm test
TEST_DATABASE_URL="$ISOLATED_TEST_DATABASE" npm test
GAME_URL="$TEST_DEPLOYMENT" node tests/invitations.js
GAME_URL="$TEST_DEPLOYMENT" node tests/hosted.js
```

The PostgreSQL test starts two independent servers, invites a private guest across them, forces both processes to stop after a sealed move, starts a third and checks the exact score after the other player responds. Tests create guests. Use a separate test deployment.

## SQLite backup and restore drill

Use Node 24 with a private directory on a filesystem that supports hard links. The command below can run while the game is serving players. It includes committed WAL pages, checks SQLite integrity, verifies the current state checksum and parses the review records. It refuses to replace an existing destination. The snapshot contains bearer tokens and private moves.

```sh
umask 077
mkdir -p "$HOME/vesper-backups"
npm run backup -- "$HOME/vesper-backups/house-$(date +%Y%m%d-%H%M%S).sqlite"
```

Use the same VESPER_SAVE setting as the server. Keep encrypted copies on another host. To rehearse recovery, copy a verified snapshot to a new private path. Run an isolated server against that copy with a different port, no DATABASE_URL and no production traffic.

```sh
VESPER_SAVE=/private/rehearsal/house.sqlite PORT=3188 npm start
```

Check the last completed review and a pending turn using an authorized test guest. Never replace the database beneath a running writer or mix a restored database with old WAL files. For PostgreSQL use the provider’s backups and restore to a separate database for testing. See [the privacy and training notes](RECORDS.md).
