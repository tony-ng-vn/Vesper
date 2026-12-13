# The square both partners need

Draw two paths on a 5×5 board. The first player connects the suns. The second connects the moons. Move one square at a time across an edge. Occupied squares stay occupied, so the paths cannot cross or share a square. Empty squares at the end are fine. Both players see all four stars, the current position and both trails. The first star of each pair in reading order is the start.

## Try the lesson chart

```text
    A B C D E
 1  ☽ · ☀ · ·
 2  · · · · ·
 3  ☀ · · · ·
 4  · · · ☽ ·
 5  · · · · ·
```

From C1, can you move toward A3 without spoiling the route from A1 to D4?

* B1 looks close. The sun must turn down to B2. The moon must start through A2, then turn right into the same B2. Each pair could still connect on its own. The team has already lost.
* C2 leaves 44 ways to finish both paths. D1 leaves 160. Count a sun route once for each moon route it permits.
* All five four-step sun routes fail. The shortest useful sun route takes **twelve** steps. Try D1, E1, E2, E3, E4, E5, D5, C5, C4, C3, B3 and A3.

Now move from A1. Either B1 or A2 works. At B2, avoid turning into the unused arm of that corner. Take C2, D2, D3 and D4. Two successful moon paths remained at the handoff. Across the entire chart only 42 of the 617 complete sun paths work, yielding 204 joint finishes.

One way to plan together is to mark the exits of each star mentally. Ask your partner which empty squares they cannot do without before you step on one. The live board identifies the active pair. After play, review can show where a route was cut, where two paths needed the same square or which alternative would have kept a finish open.

## Why change the starting board?

On the former fixed chart, A1 to E4 and A2 to E5, **all 20** shortest sun routes left the moon a way through. Each player could solve their half independently by taking any shortest path in turn. A longer sun walk could still be costly. Just 184 of 1,197 complete sun paths left a solution.

A new game draws one of 208 layouts. On every layout some shortest sun route fails. On 84 of them **every** shortest sun route fails. Each has at least two successful first steps, yet 38 have a legal losing first step too. After every successful handoff the moon player has at least two ways to win and at least one legal sequence ending in a trap. That promise depends on which moon starts. Reversing a route keeps its squares but can change where a wrong turn is possible.

A shortest-path player breaking ties by reading order solves 74 layouts. The practice partner compares complete pairs of paths on the visible board and can finish all 208 with the least total travel, from 8 to 18 steps. This is a cooperative puzzle. There is no reward for shaving steps or stranding your partner. The earlier player can still ruin the attempt and an experienced player can still direct both paths.

### What the counts measure

Across the deck, 23,458 of 75,746 complete sun routes leave at least one moon route. There are 247,392 joint finishes. Giving each layout equal weight, choosing uniformly among its shortest complete sun routes preserves a finish 48.21% of the time. Sampling uniformly among all its complete sun routes gives 29.30%. A walk that dies before reaching the sun never enters either denominator. Those figures describe two sampling rules. In particular, a wandering player can benefit from the new layouts. Human difficulty remains unmeasured.

### Reproduce the deck

Run `node scripts/constellation.js`. The independent walk marks each visited square, branches over free neighbours and releases the marks on return. Whenever the suns meet it enumerates moon walks on the remaining cells. A second pass checks traps in the opposite moon direction. It compares every live opening count against a separate bit-mask search and plays each board through the server.

| Filter applied in order | Remaining |
| --- | ---: |
| Two sun squares and two distinct moon squares | 75,900 |
| Group rotations and reflections, preserving the roles | 9,664 |
| Each pair at least three steps apart and at least eight steps in total by grid distance | 2,825 |
| At least one joint finish | 2,436 |
| At least two directions at each endpoint across joint finishes | 1,575 |
| Every viable sun route leaves at least two successful moon routes | 331 |
| At least one shortest sun route fails | 41 |
| Some moon orientation always leaves a losing walk alongside the wins | 38 |
| Restore valid orientations and deduplicate | 208 |

The spacing and choice thresholds are design decisions. Layouts related by reflection may occur at different frequencies as groups. The live draw is uniform over the 208 entries. The generator prints the deck with `--generate=1`. Run `node --test tests/constellation.test.js` for the live boards, both perspectives in review and a saved position on the old chart. Old games retain their four stars, trails and current position.
