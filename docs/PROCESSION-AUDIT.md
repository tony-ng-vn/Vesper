# The Procession · Before the reveal

Both players have selected cards by the time the dealer shows either rank. One player may have to wait for the other. What can the waiting player learn? What happens if the connection drops?

In a private room the seat that has committed sees its own card and cannot choose again. The other seat still has its full choice and sees the same table, whichever card its rival held back. When both play, each sees both ranks and the new score. A room update can tell someone that activity occurred. These tests compare contents. They make no claim about arrival times or network traffic.

## Two ways to check

The [room tests](../tests/procession-privacy.test.js) use two simulated guests with the same display name and a third guest outside their table. They play 6, 7, 8 against 8, 7, 6, then stop one card short of the fourth reveal. They repeat the interruption with each of the five remaining cards in both seats.

- Restore the room from JSON. A new connection for the same guest takes over, with only its own outstanding rank visible. A message from the replaced connection or one referencing another seat, stale revision, different table or illegal card leaves the position unchanged.
- Resolve the pair normally or end the game early by concession or timeout. A concealed move that never met a reply stays out of the opponent’s review, the witness’s report and the training examples, even when both guests opted in. Its owner retains the record of choosing it, without a result or coaching.
- In practice the guest’s choices remain the same after an Expert silently commits. Four sample draws cover different private ranks.

The [dealer sweep](../scripts/procession-privacy.js) compares each seat’s view before and after **every legal rival commitment** in two sets of positions. It checks the acting player’s Expert answer at a fixed random draw, the owner’s label and lock, rejection of another choice and the eventual public result. A deterministic subsample also goes through a JSON save and restore. No sockets, stored profiles or live sessions are involved.

| Cases | Scripts checked | Seat views before commitment | Alternative locks | Saves restored |
| --- | ---: | ---: | ---: | ---: |
| Ordered remaining hands and both scores | 232,606 | 465,212 | 1,456,720 | 15,021 |
| Public streak of length two through six | 115,808 | 115,808 | 276,864 | 2,770 |

The sets overlap. The first uses **one** legal history per reachable combination of hands and scores before the end. The second keeps **every** order of the acting seat’s spent ranks against each rising and falling streak, in both seat assignments. It includes legal sequences that the resident would never play. A fixed draw tests consistency at each position. The [strategy study](PROCESSION.md) separately checks the distributions. The sweep covers ordinary play without exchanged notes.

The [counts by round and seat](checks/procession-privacy.json) can be reproduced from the project root. The sweep takes several minutes on one CPU.

```sh
node --test tests/procession-privacy.test.js
node scripts/procession-privacy.js --progress > /tmp/procession-privacy.json
cmp docs/checks/procession-privacy.json /tmp/procession-privacy.json
```
