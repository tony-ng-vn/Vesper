# Vesper · Sitting, greetings and refreshments

## What a guest sees

A guest can rest in a chair, a bed or a place on a sofa. Each place has one occupant. When two guests choose the same chair together, the first claim accepted by the house wins. The other guest keeps their previous seat and gets a notice. For automatic arrivals at a game, the house can instead assign a free chair across the same table.

Standing is immediate. Moving more than 30 cm from the original standing point also frees the seat. Turning to look around keeps it.

The Tea table and Refectory counter offer tea, coffee, water and cake. Take one item, bring it with you and finish or return it before choosing another. A toast requires a drink. Wave, nod, bow and applause work empty-handed.

A chair belongs to the room. Joining a game, taking a turn, receiving an invitation and watching a game have separate rules. A guest can play even when every visible chair is occupied. Gestures and refreshments leave the game clock, score, sealed choices, private reviews and decision exports unchanged.

## Contract

`public/life.js` is the shared catalogue for furniture positions, approved gestures and the menu. Its domestic places come from `public/rest-places.js`. Coordinates are in world metres. The server publishes the same fields for the owning guest in `state.me` and everyone in `people`.

| Field | Meaning |
| --- | --- |
| `rest` | Registered place ID, or `null` when standing. Use `placeById(rest)` for the visual position, yaw and cushion height. |
| `holding` | Menu ID in the guest's hand, or `null`. |
| `motion` | `{ id, at }` with server time in Unix milliseconds, or `null`. A sip or bite also contains `item` so the actor can finish the movement after the hand clears. |

The guest's `x` and `z` stay at the last accepted walking position. Use the server clock offset for animation. A gesture expires after 2,400 ms, allowing 2,200 ms of motion and a brief delivery margin. The next house tick sends the cleared pose even if nobody moves.

For an individual practice table, `state.match.partnerId` identifies the assigned house resident in the second seat. Resolve it against `residents` in `public/plan.js`. This field is private to the table and is `null` in human pairings and tournaments.

Send a Socket.IO `do` event with `owner`, `verb` and the indicated `id`. A supplied `key` must still match the guest's current match, lobby or season. The socket identifies the actor. Clients cannot choose another actor, start time, item for a sip or occupant position.

| Verb | Server validation |
| --- | --- |
| `sit` | An unoccupied chair, sofa, stool or bed within 6 m of the standing point. A current lobby or match also allows a chair at that game from a distance. The Reliquary always needs unlocking. Wait 500 ms between successful claims. |
| `rise` | Release the occupied place immediately. |
| `gesture` | One of `wave`, `nod`, `bow`, `clap`, `toast`. Wait 800 ms after a gesture, sip or bite before starting another gesture. |
| `serve` | One approved menu ID within 5 m of a service point. Wait 1,200 ms between successful orders. |
| `sip` | Consume the held item once. The house selects `sip` for drinks and `eat` for cake. |
| `returnCup` | Clear the held item and any active toast. |

Distance checks use the same room and the floor plan's sight test, including Council partitions. The house limits repeated rejection notices to one every 700 ms. A change to another game, a closed lobby, dismissal of a result or departure from a season releases the seat. A new socket taking over a still-connected profile inherits control. Messages and late disconnects from the displaced socket have no effect.

For a chair chosen automatically when approaching or joining a game, send `auto: true` with `sit`. If another guest already claimed the requested chair, the house picks the free chair farthest around that table, subject to the same reach restrictions. Explicit choices and domestic seats always refer to one exact place. A full table still accepts game actions from each participant.

## Recovery and testing

SQLite and temporary preview servers keep these poses in process memory. A fresh process restores the guest's game independently of their pose. Preview guests must reach the same process to see each other.

PostgreSQL workers share transient occupancy and cooldowns under the existing house row lock. Concurrent claims are resolved in commit order. An ordinary disconnect clears the guest's pose. If a worker dies, the next active worker clears an abandoned presence once its lease expires. The lease lasts up to 24 seconds from renewal. Returning to the same profile before expiry takes over that live presence.

Run the first command with Node 24 to check distance boundaries, Council partitions, stale sockets, gesture timing, private game isolation and simultaneous claims on SQLite. The route check uses the game's pathfinder to walk from spawn through the gate and interact with each registered seat and counter. Separate SQLite and preview restart tests recover a practice match with the original partner and empty hands.

The second command also covers two PostgreSQL workers and the slower abrupt-stop lease check. Use only a fresh disposable database for that run.

```sh
node --test tests/life-server.test.js
VESPER_LIFE_LEASE=1 TEST_DATABASE_URL="$ISOLATED_TEST_DATABASE" node --test tests/life-server.test.js
```
