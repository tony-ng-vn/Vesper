# Private decisions and learning

## What a player can do

After a reveal, open **Rules** and expand the question beside the round number. The dealer shows what each side earned and why. **Review moves** keeps the same ruling with each completed round. Try a tied bid in Borrowed Time or compare the Keeper’s bonus with the Spy’s points in The Masquerade. The live clock keeps running.

In Guild Marks, open **Rules** before bidding on a tile that can close a line. **Which lines could close?** shows what either side could earn for one coin against zero, using the visible board and balances. The example leaves both bids private.

After any match, choose **Review moves**. Drag along the timeline or use Previous and Next to inspect the information available to your seat. The outline marks your move. Beneath it are the public consequence and score change when the move resolved. Use the portrait and **Match history** to return later. The history pages show 15 matches at a time. Save JSON downloads that participant’s record, which can include private cards or memory prompts. Keep it private.

Crown & Ash lets you choose another rank that was still in hand. This exchanges it with the rank from a later round, recomputes those two prizes and updates the projected total and winner. Opponents keep their original choices. The swap cannot predict how a person would react to a different first reveal. The server and review both use the same tie and high or low rules in `public/scoring.js`. Tests compare 1,008 proposed exchanges against full server replays at two and eight seats.

The 12 five-question games support a private retry on newly recorded, resolved questions. The practice view hides the original choice, solution and score change until you respond or reveal it. For example, Brass Balance shows the cancellation calculation. Sum of Stars lists each qualifying segment using column letters and row numbers. No retry changes a match, award, clock or training record. A completed review is a sequence of recorded positions, not a recording of the screen.

## What gets stored

* `server/records.js` captures accepted actions through the same function for human, bot, automatic and timeout decisions. Each event records a sequence, elapsed milliseconds since the match began, round, revision, seat, source and action ID. It retains that seat's legal choices, score, public board and available private information. Invalid and duplicate messages are excluded.
* Each commitment is captured before its move. A simultaneous round gets an outcome only when the batch resolves. If a game ends before the last commitment, there is no fabricated consequence. Resignation and automatic control changes are separate events. The terminal header includes the final score, winner, game, house setting, reason and time.
* The Masquerade, The Procession, Loadstone, Over / Under, The Ticker, Silent Auction, Borrowed Time, Guild Marks, Opal Exchange, Afterimage and Velvet River attach public scoring facts to the resolved event. The live table carries only the latest ruling. The dealer leaves older records without these facts alone. Discarded cards, blocked predictions and the next deal stay out of the ruling.
* The server archive contains all participants. A profile query checks ownership and returns just that participant's events and public results. Messages, chat and movement paths are outside the decision record. The storage operator can read the private archive. Protect the database and backups accordingly.
* SQLite commits the current state and completed records together. PostgreSQL supports multiple server processes. In the temporary preview the browser retains personal records in IndexedDB, including checkpointed parts for long games. They are scoped to the URL, guest token and browser profile. Quota eviction, private browsing or clearing site data can remove them. Interrupted or missing parts can produce a partial history. There is no central training corpus in this mode.
* Histories have no automatic expiry in the database-backed edition. Before opening a public service, define retention and deletion policies, account recovery, access controls and a mechanism for removal of previously exported examples.

## Training data

Human participation defaults to off. On a database-backed server, the guest can change **Bot training** in their profile. A match snapshots permission at its start. Disabling it affects new matches. Bot decisions can be exported independently. The operator can stream per-game JSON Lines from a private instance in a protected working directory.

```sh
umask 077
VESPER_SAVE=/private/house.sqlite npm run --silent export -- crown > crown.jsonl
```

With a server-only DATABASE_URL the same command reads PostgreSQL. The exporter reads completed, nonpartial records. It excludes unresolved commitments and nonparticipating seats, player names, chat, guest tokens, future moves and the hidden deck. Action labels, score changes and the final result can be sensitive. Review the output and keep the file out of the served directories. An opaque match ID groups examples. Do not use it, the outcome or the next score as policy inputs.

The [practice policies](BOTS.md) include three offline tables built with synthetic play and probability calculations. None of those tables use guest records. A future experiment using opted-in human choices should separate matches by ID across training and evaluation, filter out timeouts and concessions, use the legal-action mask and compare against the current bot with held-out deals. Inspect games individually. A strategy that wins a bidding contest has little relevance to a memory puzzle.

### Final table reveals

A new season opts into sharing resolved final rounds with its twelve entrants. A separate projection reads finished dealer records before disposal. One row holds the running scores, two public plays and the lot or limit, with separate layouts for the exposed hands and shared cards in Velvet River and the public declaration and witness in False Witness. The chronicle carries only these integers. It never gains another seat’s record handle, discarded cards, decision times or private notes. An honest eight pays eight through either reply, so the gallery leaves the reply undisclosed. Only complete final games with a matching score are included.

The comparison in `tests/final-reveals.test.js` uses the public outcomes observed at both seats across 800 seeded matches. The receipt round trips in `tests/twelve-preview.test.js` cover solo recovery.
