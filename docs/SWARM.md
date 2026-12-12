# Replaying 10,000 guest journeys

Two separate Node 24.22.3 processes completed the same 10,000 local journeys with seed `20261212`. Their JSON reports were byte-identical. [The full report](checks/swarm-10000.json) lists individual rooms and games. [The regression record](checks/swarm-regressions.json) includes the original failures, repaired positions and both file hashes.

| Per run | Observed |
| --- | ---: |
| Synthetic profiles | 20,346 |
| Routes across 21 rooms | 21,646 |
| Walking steps accepted by the server | 1,225,923 |
| Intermediate points checked | 3,963,801 |
| Orders consumed / returned | 6,691 / 3,309 |
| Reconnects / rematches | 1,304 / 300 |
| Withdrawn / expired invitations retried | 409 / 174 |
| Matches across 61 games | 11,495 |
| Regular finishes / resignations / timeouts | 11,362 / 67 / 66 |
| Guest / house decisions recorded | 210,066 / 15,185 |
| Duplicate submissions rejected | 21,383 |
| Ordinary / tournament gifts | 28,026 / 346 |
| Ordinary / champion pieces earned | 7,830 / 1,000 |
| Complete tournaments | 100 |

## Run and reproduce

Use a local checkout with dependencies installed. The twelve short regressions also run in `npm test`.

```sh
node --test tests/swarm.test.js tests/arrivals.test.js
npm run swarm
node tests/swarm.js --seed=20261212 --case=47
node tests/swarm.js --seed=20261212 --case=53
```

The two targeted cases now pass. To verify the full run in independent processes, use a new temporary directory.

```sh
out=$(mktemp -d)
for n in 1 2; do
  node tests/swarm.js --seed=20261212 --count=10000 \
    --report="$out/$n.json" --failures="$out/failures" || exit 1
done
cmp "$out/1.json" "$out/2.json"
sha256sum "$out/1.json" "$out/2.json"
```

The first assertion failure stops the run and saves `failure-<seed>-<index>.json` in the selected directory, or `captures/swarm` by default. It includes the replay command, case seed, game, stage, error and up to 14 recent commands apart from movement. Case numbers start at zero. Passing both `--case` and `--count` runs a range from that index. Replay on the same source revision since rule changes or additions to the sorted game list can change a journey.

## Problems found and repaired

- **Refectory arrivals.** The fixed offset placed invited guests for `sow` and `tower` at z = 27.90, inside the long bench. The server rejected both landings. Reinstating that offset only for synthetic guests reproduced the failures in journeys 47 and 53. The shared `tableArrival` helper checks the room, free floor, viewing direction and the Council partition. Both landings now use z = 27.49. All tables have a tested arrival, including the gate station. Authorization to enter the Reliquary remains separate.
- **Departure after a match.** At both corrected landings, rounding to the nearest metre placed the first pathfinding point in the table or the bench. A guest had to take a manual step before using the journal. When all immediate candidates are blocked, the planner now checks up to three more cells around the guest. Each candidate needs a clear path from the exact starting position. [Departure tests](../tests/arrivals.test.js) follow a return path from every station and exercise narrow side aisles in Clock Court and The Mint.
- **Same-room invitations.** An invited guest could be in the right room and still stand too far from any chair. The client now checks the distance to the intended table and the Council partitions before preserving an existing approach. Tests check every pair of tables in the same room.
- **Custom tournament rooms.** Previously a configured duel or final could take players to the default venue. The client now looks up the arrival from the active match ID. The simulation checked 2,527 transfers across five venues, including Stairs duels and two possible finals.
- **Clipping.** Checking points 19 cm apart missed short paths through the edge of the central table, a garden fountain and a sofa corner. Both endpoints of each failing path were clear. The shared walking plan now clips the complete line against circles and rectangles, splitting long paths at the 24 m room boundaries. A comparison with the prior plan at 2,269,701 finite points found no change to point clearance with the gate open. A separate check ran 13,673 moves from clear starts and sampled each accepted path at 64 points. The old plan missed seven obstructions. The new plan blocked all seven and gave the same answer in both directions on every path. The regression record includes all seven coordinates and the first blocked sample on each. Tests check every table circumference, all four sides of each room, the locked gate, the three failing paths in both directions and a harmless tangent.
- **Malformed movement.** A nonnumeric coordinate could be coerced, and a nonfinite distance could skip the old sampling loop. Route search could also start outside the supported world. Point, segment and path checks now reject invalid coordinates before iterating. Tests exercise both endpoint orders, enormous inputs, missing values and invalid radii.

## What each journey checks

[The runner](../tests/swarm.js) calls [the journey model](../tests/swarm-journey.js) with a fresh in-memory `emptyHouse`, the real server command handler and two to eight synthetic guest connections. A simulated clock advances through invitations, movement, play, timeouts and cleanup. Guest choices and rule randomness use separate deterministic streams. The clock and random source are restored even when an assertion fails. The report checksum covers ordered match results and decision sources, seats, revisions and action IDs, plus progress and payout counters. Random identity tokens and keys stay out of the report.

- **Travel and belongings.** The production route planner supplies paths. Identical start and end requests reuse cached routes. Guests vary their strides, check bounds and floor slope, sample each step at three interior points and confirm the accepted server position. An extra free-look path checks symmetry and 48 interior or end points when clear. Invalid landings must leave the player in place. Guests change clothes, order at a counter, carry a single item, reject a second order, sit, return or consume the item and try to use it twice.
- **Play and privacy.** Competitive guest moves come from the owner's legal choices. Solo and cooperative decisions use the game solver. The house runs its own policies. The journey checks invitation withdrawal and expiry, exclusive chairs, illegal and duplicated decisions, private sealed choices, reconnections, seat reversal on rematch, bounded termination and cleanup. Each result must produce one archive with contiguous events, legal recorded choices, matching scores and owner-only review events.
- **Accounting.** A separate expected balance starts each profile with three pieces. Gifts conserve total pieces. A winning guest earns one ordinary piece, including each winning partner. A resigning guest cannot collect the win. The test compares the expected wallet, win count and total games with the profile after settlement, duplicate controls and departure.
- **Tournaments.** Every hundredth journey runs a three-to-eight-player season. Starting stacks, groups, knockout and exile vary. The independent season bank checks transfers between main rounds, podium gains of two, a floor of zero on losses, duel gains of one, successful exile recovery to at least two and the ten-piece champion award. It also checks active venues, tie breaks, eliminations, the final winner and release of rooms and season references.

## What the results mean

The browser tries to find a free chair for standalone matches. Tournament transfers place guests at the correct table. To test how the server handles competing claims, the simulation explicitly requests the same first chair for every arriving tournament guest. All available seats filled without a double assignment. The remaining 161 arrivals could keep playing while standing. This figure measures forced contention in the simulation. The [browser test](../tests/season-browser.js) checks the tournament player's room and distance from the intended table.

These are sequential simulations with actual game modules and synthetic inputs. They open no listener, database or external service. They measure logic coverage. Browser rendering, socket timing, database recovery and concurrent capacity need separate checks. The interactive client checks walking segments. The server also accepts legal destination transfers for invitations and journals, so this exercise cannot establish continuous server-side movement enforcement.
