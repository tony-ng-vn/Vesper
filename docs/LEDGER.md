# The Ledger · Let the last player go over

**You trail 16–24. It is your last pick.** Your opponent just took A3. Choose a tile in column A. All the other tiles on row 3 are already gone. Crosses are used tiles.

| | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| 1 | 2 | 6 | 7 | 6 | 3 |
| 2 | 7 | 2 | 1 | 4 | 7 |
| 3 | × | × | × | × | × |
| 4 | 8 | 1 | 2 | 1 | × |
| 5 | 4 | 3 | 4 | 5 | 5 |

A4 gets you to 24. B4 then gives your rival 25. A2 leaves the same escape at C2. **Take A5 for 20 or A1 for 18.** Neither leaves a legal one-point reply. Even the smallest reply makes your rival bust. This is a reason to check an opponent’s budget before calculating your own total.

Replay the position with E4, E3, D3, B3, C3, A3. Those six values in order are 5, 9, 3, 6, 8, 9. In a finished game the private review compares the attainable result and names a reply when taking a higher total would give it up.

## How often does an opening matter?

On 1,536 fresh seeded boards at 3101881, best play led to **5 wins for the first player, 1,531 draws and zero wins for the second**. That is a sample of deals. Each individual deal is solved by searching to the end. A separate exploratory set of 1,024 boards at 9207756 included one forced second win, six forced first wins and 1,017 draws. The high draw rate makes this a demanding problem of recognizing mistakes, and a weak choice for an elimination game between two nearly perfect players.

On those 1,536 boards the old Expert gave up the best result on **458 openings**. After its first pick, optimal continuation left 2 wins, 1,078 draws and 456 losses for that seat. Expert now considers only moves preserving the best attainable match result, using its previous shorter forecast to choose among equals. All 1,536 opening choices passed this test. A bot that plays a losing opening can still beat an opponent who misses the refutation.

The first board in that set illustrates the danger.

| | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| 1 | 3 | 1 | 9 | 4 | 1 |
| 2 | 2 | 7 | 7 | 9 | 8 |
| 3 | 5 | 6 | 3 | 2 | 5 |
| 4 | 6 | 6 | 4 | 7 | 3 |
| 5 | 4 | 1 | 2 | 8 | 5 |

B2 allows E2 and a forced loss. C1 guarantees at least a draw. C1, D1, A1, A4, A3, B3, B4, B2 is one best line to 23–23.

| Expert facing House | Wins | Draws | Losses |
| --- | ---: | ---: | ---: |
| Previous opening seat | 150 | 501 | 117 |
| Previous second seat | 525 | 228 | 15 |
| Revised opening seat | 196 | 572 | 0 |
| Revised second seat | 582 | 186 | 0 |

These are actual bot games on another 768 deals, each played twice with the roles reversed. Counting a draw as half a point, Expert rose from **67.68% to 75.33%**. Approximate 95% intervals for the individual means are ±1.38 and ±1.08 percentage points, using the two games on a deal as one observation. No human performance or enjoyment can be inferred from these numbers.

## Checking the result

At any turn after the first, the previous square has eight other cells on its lines. At most six of them could have been used. A free choice outside those lines therefore never occurs. Mark the remaining cells in a 25-bit integer. After each candidate pick search all legal replies, reversing whose result is being valued at each step. Alpha–beta pruning can skip replies that cannot change a comparison. On the last turn a mask of affordable values distinguishes a win, draw or loss. Two busts are a draw.

The server and the review share this search. The test independently branches through the live dealer over the last three picks, including double busts. It also plays the worked position and tries all replies to the two winning choices. The study checks a line of best moves through the dealer on every deal. It never loads a human game.

```sh
node --test tests/ledger-study.test.js
node scripts/ledger.js --count=1536 --seed=3101881
node scripts/ledger.js --count=1024 --seed=9207756
node scripts/ledger.js --play=1 --count=768 --seed=431121
node tests/bot-latency.js --games=ledger --skills=expert --trials=128 --seed=432190
```

To rerun the earlier policy, use a clean archive of revision `7fe15bf` with just `scripts/ledger.js` and `public/ledger.js` copied in. This keeps the same game logic and random streams. The score is from the perspective of whoever is choosing a tile, including the second seat.
