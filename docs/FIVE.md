# When five becomes impossible

In Veiled Five, black owns H5, H6 and H7. Only four squares are empty, A1, A7, H8 and H9. Black can still win by playing H8, letting white play A1 and then taking H9. The other lines are already blocked.

**What if black plays A7?** Three squares remain. White will play twice and black just once. Black can never fill both gaps. The dealer calls a draw now. The private review explains why the turn ran out. This position comes from the [House game in the regression suite](../tests/five-draw.test.js).

## Which line is still open?

In Gomoku and Veiled Five, five or more stones in an uninterrupted line wins immediately. If play continues with R empty squares, the next player has at most ⌈R/2⌉ placements and the other player ⌊R/2⌋. Scores show the longest runs already made. A four against a three can still be a draw.

The [dealer](../server/boards.js) and [review](../public/coach-board.js) use the same [test](../public/deduction.js). Scan every straight segment of five cells, including both diagonals. There are 140 on a 9×9 board and 252 on an 11×11 board. A player needs a segment with no opposing stone and at most as many gaps as they have turns left.

- Every winning run contains at least one such segment. A stone already placed cannot move or change colour.
- If a segment passes, that player could fill the gaps while the other plays outside it. The turn count guarantees enough squares outside the segment for those replies. A win elsewhere en route would also show that a draw was avoidable.
- If no segment passes, even two cooperating players cannot produce a win by placing stones. This says nothing about the best reply from a position that still has a chance.

High Ground allows covers, so this argument does not apply there. Existing saves continue to a win or a full board. The new rule adds no line hints during play. A private Veiled Five review reconstructs ownership from the visible marks and the player’s own earlier moves. It skips the explanation if that history is incomplete.

## Same moves, shorter draws

At seed 241214, each row follows the same placements under both rules until the first ending. The older dealer plays on. Each row contains 64 matches between two copies of the named policy.

| Table | Policy | Draws | Placements before | Placements now | Most saved in one draw | Different final scores |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Gomoku | House | 33 | 4,782 | 3,715 | 37 | 1 |
| Gomoku | Expert | 34 | 5,006 | 3,914 | 36 | 0 |
| Veiled Five | House | 29 | 4,384 | 4,025 | 23 | 0 |
| Veiled Five | Expert | 64 | 5,184 | 3,355 | 32 | 34 |

**4,347 placements disappeared across 160 draws.** Every winner and every winning move stayed the same. In 35 draws the omitted moves would have improved a longest run. A player’s personal best can therefore differ. Two Experts with perfect recall still drew all 64 Veiled Five games. A shorter ending does not settle whether these opening choices are interesting to people.

Run `node --test tests/five-draw.test.js tests/fork-defense.test.js tests/high-ground.test.js` and `node scripts/five-draw.js`. The [comparison](../scripts/five-draw.js) checks the acting seat’s pre-move view under both rules. Whenever the full-board game reaches four empty squares, it also explores every legal finish from that point, checking the line test against the original dealer at every nonterminal step.

## How should you answer B5?

Try D5 instead of reaching for the centre at E5. The Expert now answers B5 this way in all four orientations. You can see the opening mark even if the sigil hides who placed it. The first player still has 79 choices on the next turn.

The [reply comparison](../scripts/veiled-replies.js) pins those first two placements, then keeps the players’ random streams independent. The table shows **first player wins, draws and second player wins**, in that order, at seed 567897.

| First move and reply | House opens, Expert replies | Two Experts | Every third move, then two Experts |
| --- | --- | --- | --- |
| B5 and E5 | 0 / 0 / 128 | 26 / 102 / 0 | 36 / 267 / 41 |
| B5 and D5 | 0 / 0 / 128 | 0 / 128 / 0 | 8 / 315 / 21 |

Mirroring the board across row 5 leaves 43 distinct third moves. The last column plays each through eight rotations and reflections. The strongest third move against E5 won all eight trials. Against D5 the largest count was three. A safer reply here also produces more draws. Neither result proves that D5 holds against every continuation.

## What if the first player takes the centre?

After E5 the Expert now leaves a gap, choosing C5, E3, G5 or E7 at random. A wider gap alone invites a different attack. Try E5, C5, D2. With the earlier Expert responding D4, the first player won all 16 trials against that third move.

The Expert now changes its reply according to where the third mark fell. Against D2 it mirrors C5 at G5. If the mark is E2, on the same file as E5, it closes the other end at E6. Rotating or reflecting the position rotates or reflects those replies.

| First move, reply and policy | House opens, Expert replies | Two Experts | Every third move, then two Experts |
| --- | --- | --- | --- |
| E5 and D5 | 1 / 0 / 255 | 0 / 256 / 0 | 86 / 595 / 7 |
| E5 and C5, earlier continuation | 0 / 0 / 256 | 0 / 256 / 0 | 32 / 653 / 3 |
| E5 and C5, new continuation | 0 / 0 / 256 | 0 / 256 / 0 | 0 / 636 / 52 |

Each of the 43 third moves received 16 trials at seed 294613. This sample gives no wins to the first player after C5 and the revised fourth move. **What if the first player changes the fifth move too?**

| After E5, C5 and D2 | House opens, Expert replies | Two Experts | Every fifth move, then two Experts |
| --- | --- | --- | --- |
| D4 | 0 / 0 / 128 | 128 / 0 / 0 | 64 / 1,123 / 45 |
| G5 | 0 / 0 / 128 | 0 / 37 / 91 | 6 / 1,064 / 162 |

At seed 1028311 each of the 77 legal fifth placements received 16 trials. All six first-player wins after G5 came from **H4**. A rival who changes their next move can still win.

A separate check at seed 693186 pins E5 and C5, then tries all 79 legal third moves in eight orientations. With Expert opening, first-player wins went from 34 to 0 in 632 games. With House opening, they went from 26 to 0. The second player always used Expert. The unforced Expert matches still produced many draws.

## Reproduce the openings

The output gives the largest first-player win count as `worst` and the first move to reach it as `strongest`. The first two result columns pin the moves named in the row. The final column pins one additional placement. Both seats then choose their own moves until the dealer finishes the game. Each policy sees only its own view and remembered public play. The earlier continuation runs the same dealer with the strategy from revision `debfe09`.

~~~sh
node --test tests/board-openings.test.js
node scripts/veiled-replies.js --opening=B5
node scripts/veiled-replies.js --opening=E5
node scripts/veiled-replies.js --opening=D2
baseline=$(mktemp -d)
git archive debfe09 package.json 'public/*.js' 'server/*.js' | tar -x -C "$baseline"
node scripts/veiled-replies.js --opening=E5 --before="$baseline"
~~~

For the trial of all 79 third moves use `--opening=C5 --seed=693186`. Repeat with `--challenger=house` to change the first player after that third move. Add `--before="$baseline"` for the earlier responses.
