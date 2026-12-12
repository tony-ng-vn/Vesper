# Vesper 2.4 · Keeping a seat

## Playing together

Open a table and choose a private game. Invite an available guest directly or share the table code. A direct invitation lasts two minutes. The sender can withdraw it, and the recipient can decline. Withdrawal cancels that invitation. Anyone who already has the separate table code can still use it while a seat is open. Close the waiting table and start another to replace its code. Full tables and tables with offline hosts disappear from the available list.

Each guest needs a separate browser profile. Opening a second connection with the same guest token transfers control to it. A returning player sees their own sealed choice. Their opponent sees no pending rank. After a two-person game outside a tournament, either guest can offer another game. Acceptance starts a new match with seats reversed. Leaving the result closes the offer and keeps the previous record.

Waiting-room messages go to the seated guests. A message written for a previous table cannot silently become room chat. Whispers to an offline player report the missed delivery. House chat remains public, including the last 20 messages sent to arrivals.

## Watching a tournament

Only guests seated in the upcoming phase need to signal ready. A viewer can advance a bot-only stage. A player who becomes a spectator can keep the previous result open. The next round waits briefly for reconnecting seats, even if the preceding duel ended during their reconnect.

The standings show the next guests needed and list public scores, the current round and the clock during play. `season.waiting` contains the IDs of unready online or reconnecting participants. `season.tables` contains only the game ID, seat names, scores, round, deadline and completion flag. The scoreboard refreshes on resolution without signaling a sealed bid. It omits hands, notebooks and table identifiers.

## Turns and interruptions

The server validates a move against its match ID, current revision, active seat and legal actions. The current browser also identifies the guest and seat. The browser can retry one unconfirmed move after receiving a fresh matching state. Replaced sockets cannot act. Stale table, waiting-room and tournament commands carry their original key, and tournament controls include the original day and phase.

| Situation | Server rule |
| --- | --- |
| Two guests, or a pairing in a shared tournament | 90 seconds per decision. A sealed bid leaves the remaining seats on the original deadline. |
| One missing decision in a duel | The missing seat loses. Both guests lose an unfinished cooperative attempt. |
| Both decisions missing in a simultaneous duel | The table records a draw. Tournament tiebreak rules can still advance one contestant. |
| Shared Crown & Ash with three or more seats | The server fills only missing choices with legal bot actions. An unanswered next round gets its own deadline. |
| Practice or one-guest tournament | No per-turn clock. The Great Square retains its own hour limit. |
| Disconnect between tournament rounds | A 12-second grace period protects a temporary reconnect before the remaining ready guests advance. |

Deadlines continue during an outage. Each new connection checks its own restored match before play. A late concession cannot overturn a timeout. In a house with no live server, the next active worker resolves overdue turns.

## Personal history

A completed match creates one private review for each participating guest. Players see their own moves, prior visible clues and public consequences. The Oracle keeps each guest's questions and answers in that guest's review. An unresolved commitment has no invented result. See [recording and training](RECORDS.md) for export and consent.

**My record** starts with matches settled since 2.4. It does not reconstruct older results. Each guest receives a private `me.ledger` keyed by game ID. Reconnecting and reading reviews leave these counts unchanged.

| Field | Meaning |
| --- | --- |
| `wins`, `draws`, `losses` | Actual outcomes, including concessions and timeouts. A cooperative solve credits both seats. |
| `moves`, `last` | Accepted manual decisions across settled matches and the latest settlement time in Unix milliseconds. |
| `finished`, `best` | Fully recorded normal endings with at least one manual move and no automatic moves for that seat. Best is the highest personal score from these finishes. |
| `clean`, `skill` | Wins among those finishes with no guest moves filled by automatic control or timeout. The strongest practice level beaten this way is optional. |

The ledger includes independent games and tournament games. Automated practice opponents are separate from automated choices for guest seats. The public presence list excludes this ledger, private history, chat and the guest token.

## Save modes

For setup, backups and restore drills, see [hosting](VERCEL.md). Keep all database copies and receipt keys private.

* **PostgreSQL** shares state across server processes. Each 125 ms batch serializes decisions, completed reviews and remote deliveries in one transaction. Movement coalesces between commands and publishes the latest presence once per batch. A new worker releases its schema locks before attempting to create or update the shared row. A failed transaction triggers a reconnect for committed state. This model targets a small house with one shared state row.
* **SQLite** runs in one process on persistent disk. The first 2.4 startup indexes the existing review archive by guest and end time. Each match settlement, ledger and archive update commits together. A second stale writer cannot overwrite a newer revision. Three checksummed snapshots protect recent state. If the latest fails verification, restart uses the newest valid snapshot and separates later review rows so that an unfinished hand cannot expose the lost result. Operators can inspect `vesper_damaged_revisions` and `vesper_detached_records` privately. For older archives without revision tags only a known conflict with a live hand can be identified. If every revision fails, restore a verified external backup.
* **Temporary preview** seals a guest-bound receipt for personal progress, solo play, practice and bot tournaments. Shared games depend on reaching the same live process. IndexedDB stores personal reviews. If a write fails, the server retries on reconnect and can include up to eight unacknowledged reviews or checkpoint parts in the encrypted receipt. It drops older pieces first to protect the current game within 60,000 encoded characters and 1 MiB of decoded data. Acknowledgement follows a successful browser transaction. Missing pieces produce a partial review. Download the JSON when browser storage is unreliable. Losing the token, changing origins or rotating the receipt key can prevent restoration. Preview data is unsuitable for ranked play.

## Review verification and exports

New SQLite reviews carry two SHA-256 checksums in a separate table. A history page verifies the owner list and header without fetching every move. Opening a review verifies the decision stream against that same header. A damaged review is withheld while other matches stay available. Backup and export tools check the archive and its guest index before releasing data. A corrupt move can leave its intact header visible while the detail page reports that the review is unavailable.

The original five-column table remains compatible with 2.3. Existing 2.3 files can be backed up or exported read-only. Legacy rows, including rows added later by a 2.3 writer, receive structural checks. They have no original checksum to authenticate their contents. These checks detect damage. Anyone with write access to the database could replace the checksums. PostgreSQL relies on its own storage integrity and backups.

Prefer exporting from a verified backup in a protected directory outside the served project. Use an unused filename on a filesystem with hard links. For SQLite, leave DATABASE_URL unset. With DATABASE_URL configured, the same exporter reads PostgreSQL. Protect the resulting file as private game data.

```sh
umask 077
VESPER_SAVE=/private/backup.sqlite npm run --silent export -- crown --output /private/crown.jsonl
```

The optional `--output` path publishes a complete file with mode 0600 and refuses to replace an existing file. Without it, JSON Lines still stream to stdout. A human training sample requires explicit consent for its seat. The exporter omits partial matches and unresolved moves. Keep matches grouped when splitting training and evaluation samples.

## Rehearsal

Use Node 24 and a dedicated disposable test database. The following checks create test guests and terminate only their own temporary game processes. The browser test uses headless Chromium, defaults to /usr/bin/chromium and accepts a CHROME executable path.

```sh
node --test tests/continuity*.test.js
TEST_DATABASE_URL="$ISOLATED_TEST_DATABASE" node --test tests/continuity-sockets.test.js
VESPER_LOCK_ORDER=1 TEST_DATABASE_URL="$ISOLATED_TEST_DATABASE" node --test --test-name-pattern="schema locks" tests/continuity-sockets.test.js
ENDURANCE_PG=1 MINUTES=1 TEST_DATABASE_URL="$ISOLATED_TEST_DATABASE" node tests/endurance.js
VESPER_WALL_CLOCK=1 TEST_DATABASE_URL="$ISOLATED_TEST_DATABASE" node --test --test-name-pattern="real deadline" tests/continuity-sockets.test.js
node tests/continuity-history.js
node tests/continuity-reconnect.js
node tests/continuity-spectator.js
node tests/continuity-timeline.js
```

Run the lock and endurance checks separately on disposable databases without other workers. The lock check pauses a writer while a replacement process starts. It verifies that the writer can deliver events immediately, including when the replacement is waiting for the same house row. A one-minute two-worker rehearsal completed 21 matches, 294 accepted moves, 147 rounds and eight joint restarts. Each accepted move was also sent a second time.

Without TEST_DATABASE_URL the PostgreSQL test is skipped and the optional 90-second rehearsal runs against disposable SQLite. In a local PostgreSQL rehearsal a sealed guest reconnected at 43 seconds. Both game processes stopped before expiry. A third worker enforced the original deadline, one forfeit and the privacy of the unresolved bid. The browser drill plays seven moves, refuses a write, dismisses the result and reopens the same review through four process replacements. It checks blocked and stalled database opens, recovery when storage returns, an exact JSON comparison and a single stored row.

The reconnect check drops a page-two history request and restores an offline detail view. It keeps the selected move after restart, then checks that a new guest gets an empty history. The spectator check follows a three-player tournament into an elimination duel. It checks the countdown and public score before taking a seat in the final and resolving a prize. Set SHOTS to a private output directory for screenshots.

The timeline check uses 20,000 synthetic reviews across 251 guests. It alternates the 2.3 query and 2.4 index on the same database, comparing a 16-row page at offset 45. All 51 timed pages matched. Median read time in one shared cloud run was 7.730 ms with the older query and 0.285 ms with the index. The one-time migration took 306.6 ms. These measurements describe local SQLite reads only.
