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
| Veiled Five | Expert | 64 | 5,184 | 3,714 | 25 | 21 |

**3,988 placements disappeared across 160 draws.** Every winner and every winning move stayed the same. In 22 draws the omitted moves would have improved a longest run. A player’s personal best can therefore differ. Two Experts with perfect recall still drew all 64 Veiled Five games. A shorter ending does not settle whether these opening choices are interesting to people.

Run `node --test tests/five-draw.test.js tests/fork-defense.test.js tests/high-ground.test.js` and `node scripts/five-draw.js`. The [comparison](../scripts/five-draw.js) checks the acting seat’s pre-move view under both rules. Whenever the full-board game reaches four empty squares, it also explores every legal finish from that point, checking the line test against the original dealer at every nonterminal step.
