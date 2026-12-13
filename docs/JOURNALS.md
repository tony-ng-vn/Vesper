# Twelve season journals

The house keeps each player's most recent finished journal. By default the server continues to save each journal inline. A house with many returning Twelve guests can opt in to sharing identical pages. The dealer still builds each guest's view. Each private seat number, desk and review link is stored separately with that guest's ID and a digest of the pages. A changed view gets a different digest. New public score fields travel with the pages automatically. Stale pages disappear when their last reader finishes another season.

This saves space on every subsequent transaction. Finishing a tournament and opening a journal now require compression or decompression. There is no benefit for a house without completed Twelve seasons. Already shared pages are never recompressed during ordinary play. Compression provides no secrecy. Protect the entire database and every backup as private information.

## Operating requirements

1. Use Node 24 with the project dependencies installed. Rehearse both directions on a private copy. A conversion applies to a whole house and all future seasons.
2. Upgrade every worker to a release that reads this format. Put the service into maintenance and stop **all** workers, scheduled writers and autoscaling replacements. Keep them stopped during either conversion.
3. Verify a complete, restorable backup first. Never roll back an older snapshot over newer play. Before downgrading to an older release, unpack the **current** state with this release, while still offline. An old worker cannot read packed journals.
4. Use a private directory outside the static site and the repository. Choose unused output paths. Keep prior saves and backups until the new house and its reviews have been checked.

## Single writer on SQLite

Use the real SQLite filename, including the trailing `.sqlite` on legacy `.json.sqlite` saves. For example, from the project root run

```sh
umask 077
node scripts/journal-copy.js pack /private/live.sqlite /private/packed.sqlite
```

This reads the source, including committed WAL pages. It verifies the archive and all revision hashes, converts every retained revision, compares each player's journal and publishes a new verified file. The original stays in place. Point `VESPER_SAVE` at the new filename for the next start.

To turn sharing off, stop the writer again and unpack the latest save to another unused file. For example, run

```sh
node scripts/journal-copy.js unpack /private/packed.sqlite /private/restored.sqlite
```

Point `VESPER_SAVE` at the restored file before restarting. Never move a database independently of a live WAL file.

## PostgreSQL

Take a complete provider backup including the private records and outbox. Wait at least 24 seconds after the last worker exits for presence leases to expire. Set `DATABASE_URL` securely to the offline database. The following command **updates the current house row in place**.

```sh
umask 077
node scripts/journal-copy.js pack --postgres /private/before-pack.json
```

The transaction refuses a competing row lock or live lease, checks every journal and writes the previous row to a new private file before updating the row. That file only contains the house body. Keep the full provider backup for disaster recovery. If the command is interrupted or reports an error, keep workers stopped and verify the database before retrying. A connection lost during commit may leave the result unknown.

To return to inline journals, repeat the same offline precautions and back up the latest data. Run

```sh
node scripts/journal-copy.js unpack --postgres /private/before-unpack.json
```

Both directions preserve the records table. Restart only one compatible release across all workers, check that a returning player can open the journal and their own review, then reopen the service.

## Verification

Run `node --test tests/journals.test.js` locally. Run `bash tests/storage-check.sh checks` with PostgreSQL binaries installed for the isolated database checks. The test suite uses synthetic players and a temporary database.

A packed page or private block is limited to 128 KiB after decompression. Larger new journals stay inline. A damaged reference, a wrong owner or an invalid page raises a private notice without returning the journal. Keep the suspect save for diagnosis and recover from a verified backup if needed.
