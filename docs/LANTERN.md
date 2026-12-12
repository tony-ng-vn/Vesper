# When the best Lantern Hunt move is a certain miss

Try **Clock Court → Lantern Hunt**. Suppose your rival opens on C3. If it reads **5**, the lantern is at F1, F5, A6 or E6. Every direct guess has the same problem. If it misses, the distance identifies one square and your rival gets the next turn.

**Try A1 instead.** It cannot win immediately. It gives exactly two possible clues.

| A1 shows | Targets still possible |
| --- | --- |
| 5 | F1 or A6 |
| 9 | F5 or E6 |

Your rival is now guessing between two squares. With best replies, this doubles your chance from 1 in 4 to 2 in 4. B2, D4, E5 and F6 do the same job. Expert can now play these moves. Review moves explains the choice from the distances visible before your probe. House and Relaxed still guess possible targets.

There is a different reason to miss when C1 reads 7 and C2 reads 6. F5, A6 and E6 remain. Each direct miss again gives away the answer. C3, C4 and C5 each give the same distance for all three targets. Use one to pass the decision back. With three such moves left, you can force your rival to risk the first direct guess. With two left, a rival who understands the tactic can send it straight back.

## What is proven

Both examples use the posted 6 × 6 rules, a uniform secret location and no private clues. Once prior distances are fixed the surviving targets are equally likely. Count wins for the player to move. A direct hit counts once. Each miss group contributes its size minus the number of targets the opponent can win from that group. Take the largest sum over legal probes. There is no benefit to mixing moves because both players see the same clues and move in sequence.

| Opening model | Best first move | First seat | Second seat |
| --- | --- | ---: | ---: |
| Both players confined to possible targets | Any of the central four | 19/36 | 17/36 |
| All legal probes | Any of the central four | 18/36 | 18/36 |

The restricted calculation models the blind spot in the old Expert search. The second line gives the exact value of the game. An opening at A1 gives the first seat just 16/36. These fractions assume optimal continuation. They do not predict a person's win rate.

Run `node --test tests/lantern.test.js`. The independent search checks all 1,296 target and probe combinations through the rules, then solves 5,455 classes of positions. Each class has the same remaining targets and the same number of previous probes. The identities of previous probes matter for legality. They do not change the value because each would give a constant distance on every subset of the remaining targets. The search compares 149,614 legal probes across representative histories to the shortcut in [lantern.js](../public/lantern.js). In 20 classes every optimal probe is a certain miss.

The shortcut uses a property verified on this board. With n targets the best reply wins half rounded up, with one exception. If three targets have three distinct pairwise distances, the reply wins one plus the parity of the number of remaining constant-distance probes. Recheck this before changing the grid, repeat rule or prior. The original [balance runs](BALANCE.md) predate this policy change.
