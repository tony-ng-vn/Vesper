# The Last Fence · Give two squares away

In the Observatory, invite another player to try this position. Count columns A to G and rows 1 to 7 from the top left, including the dots. Draw the following edges in order. Keep the turn whenever you close a square.

```
D1 A2 E2 G2 A4 C4 G4 D5 F5 A6 C6 E6 G6 B7 D7 F7
```

Seat one leads 2–0 and moves next. B5 is the only edge that immediately scores. Try both continuations before reading further.

| Edge | Immediate gain | Final score with best replies |
| --- | ---: | ---: |
| B5 | 1 | 4–5 |
| B3 | 0 | 7–2 |
| Any other edge | 0 | 2–7 |

**B3 offers two squares at once.** The rival can close both with B5 but must then open a chain of five. You can collect the entire chain. Taking B5 yourself lets you close B3, then forces you to open that same chain. A point gained now can cost three at the finish.

The original review praised the immediate closure even when B3 was the only winning move. Review now compares the final scores for every legal edge with thirteen or fewer edges left. It uses the same endgame calculation as Expert. House solves the last ten. Early advice still describes local threats. The exercise uses optimal replies and gives no odds against a particular person.

## Can the first player force a win?

**Every one of the 24 openings loses 3–6 under optimal play.** The first move is a poor choice of privilege to give a higher seed. Use two legs with seats swapped and sum the squares. Optimal play then ties 9–9, so pick a different deciding game beforehand. The house rules and tournament selection remain unchanged by this study.

With no open edges the remaining margin is zero. Removing an edge that closes b squares earns b plus the next margin, since the player moves again. Removing an edge without scoring gives the negative of the next margin. Maximize over open edges. Earlier square ownership affects the running score but cannot change future closures.

Run `node scripts/fence.js` to solve all 16,777,216 edge sets offline. It checks 864 local scoring and turn cases through the live rules, evaluates 201,326,592 transitions, plays one optimal continuation for every opening and compares 2,184 endgame actions to the small runtime solver. The full table uses 16 MiB and stays out of the game. Run `node --test tests/fence.test.js` to check all 255 nonempty edge sets below the exercise independently through legal play and read the two resulting review lines in the test.
