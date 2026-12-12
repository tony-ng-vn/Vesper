# Silent Auction

When the first four lots leave you level at 5–5 with five coins against three and the rail ends in 1, 6, buying the 1 for four hands your rival the last lot. Bid zero or one. Even if the rival buys the 1, you can still force the 6. To try this yourself, open **History**, choose a completed Silent Auction and select **Test a bid** at a move with at least two choices.

The drill tests a predictable price against its toughest legal reply. A reply here is hypothetical. The calculation uses the recorded pre-bid balances, rail, score, seat and published tie rule. It has no input for a later reveal. The next comparison assumes both players choose optimally thereafter. An ordinary expected score counts 1 for a win, ½ for a draw and 0 for a loss. A mixed plan can protect more than any predictable price.

## What changed

The old Expert model estimated the future from coin share before switching to a different three-lot search. The new solver prices the rest of the public rail from the first decision. The House and Relaxed policies keep their existing play. A currency transfer occurs only on a successful bid, and no new tiebreak affects the game score.

During cuts in The Twelve the higher qualifier already advances on a draw. A final draw can clinch the series if the remaining points cannot overturn the leader, including the higher qualifier's advantage at equal series points. The mark follows the seat with that benefit when seats swap. For example, in the second edition the higher qualifier can win leg one and clinch on a drawn Silent Auction in leg two. In that case the other seat needs a win to stay alive. A draw at an ordinary table, in a heat or in an older save without the mark remains neutral for the policy and drill.

An exchanged note can suggest one coin above the observed rival price. The suggestion must preserve the table value even if the prediction is wrong. For a counterexample to the old behavior, deal 1 through 6 and reveal (6, 0), (7, 0), (0, 14). Both seats have three points. The first seat holds two coins against one. Even if a report correctly predicts the rival will bid one, paying two for the 4 leaves no coins to contest the 6. Bidding zero or one preserves a winning line.

## Why a small search is enough

Use utility +1 for a win and −1 for a loss. The utility of a draw is zero by default or ±1 when the announced qualification rule makes it decisive. With one lot left the richer seat can always outbid the other. If balances are equal either seat can ensure at least a cancellation by bidding its full balance.

For each earlier lot, add prices in ascending order. Suppose all prices below i have been solved. When one player bids i, the outcome is identical for every lower rival bid. Only the winner pays. So the entire lower-price game can occupy the first cell of this matrix.

| Your price | Rival below i | Rival at i |
| --- | --- | --- |
| Below i | Previous game value | Rival pays i |
| At i | You pay i | Neither pays |

Use a pure saddle where one exists. Otherwise choose the mixing weight that equalizes both columns, keeping the earlier mix conditional on a lower bid. The opponent has the dual row calculation. Extra cash cannot hurt because every cheaper legal plan stays available. As i increases the value of buying cannot rise and the value of letting the rival buy cannot fall. This permits early exit once higher offers cannot improve the result. One above the rival's budget is enough to force a purchase.

The regression certificate separately expands all legal bid pairs for three short rails, three tie utilities, starting balances zero through five, and margins −3 through +3. From each terminal score it checks that no pure response on either side can cross the computed value by more than 1e-9. Neither this finite check nor the floating-point implementation is a formal proof over all JavaScript inputs.

## Why the Expert sometimes deviates

When both seats have all 15 coins, a neutral optimal policy can recommend the same price repeatedly. Two copies of the neutral solver would average 70.32% scoreless games across all 720 lot orders. Until the first sale, the ordinary Expert shifts small amounts of probability toward other bids, reducing the chance of an identical seal. It rejects a shift that would breach the total allowance against any single opposing bid. The bound includes the continuation risk of another tie. After a sale, in the last two lots, or when a draw decides qualification, the Expert uses the table objective without this adjustment.

For neutral temperament the worst expected score from an opening is 0.415 against a rival who knows the distribution but cannot see a pending seal. Across tested temperaments from −0.85 to +0.95 the lowest bound is 0.40075. The price of more varied openings is measurable exploitability. This calculation is for ordinary independent tables. The score is not a probability of a win or a promise of progression in the tournament.

We rejected treating every draw as a loss. That rewards a desperate gamble even in positions where the actual rules favor protecting a draw. A milder experiment penalizing draws by 0.4 after the first sale reduced the worst expected score to about 0.28 for one deal (6, 4, 5, 1, 2, 3). Keeping all exploration before the first sale makes the cost easier to check.

## Reproduce the measurements

Use Node 24 or newer at the repository root.

```sh
node --test tests/auction*.test.js tests/twelve*.test.js
node scripts/auction.js --salt=last-rung-C8e921
```

For the before-and-after run, supply the previous server/bots-duels.js from the same branch. The measured baseline was 1d88a53. The temporary file belongs beside the imported server modules so its relative imports resolve.

```sh
(
  set -eu
  baseline=$(mktemp server/auction-prior.XXXXXX.mjs)
  trap 'rm -f "$baseline"' EXIT
  git show 1d88a53:server/bots-duels.js > "$baseline"
  node scripts/auction.js --salt=last-rung-C8e921 --legacy="$baseline"
)
```

All 720 public lot orders appear once in each mirror. Different opponents meet in both seat orders with the random streams kept attached to their roles. These paired runs check symmetry and do not double the number of independent deals. The salt above was held out until after selecting the policy. All seats are local synthetic players with neutral temperament. A second analytical pass checks every pure reply before a sale, including the effect of further cancellations.

| Mirror | Scoreless | All draws | Lots sold per table | Combined points | CPU for 720 tables |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous Expert | 176 | 343 | 3.10 | 10.64 | 2.88 s |
| Revised Expert | 38 | 360 | 3.91 | 13.59 | 1.61 s |

The scoreless count dropped 78%. Scored draws increased. Half of the new mirror matches still ended drawn. On a separate tuning stream the old and new scoreless counts were 180 and 38, with 371 and 365 draws respectively.

| Revised Expert against | Wins | Draws | Losses |
| --- | ---: | ---: | ---: |
| Previous Expert | 1,046 | 248 | 146 |
| House | 1,150 | 150 | 140 |
| Divide cash evenly over remaining lots | 1,330 | 48 | 62 |
| Bid 1.5 times lot value, rounded down | 1,276 | 104 | 60 |
| Save for a five, six or the last lot | 1,360 | 12 | 68 |

Timing came from Node v24.22.3 on one shared cloud CPU at low priority. The previous policy used its original duel entry point with the same seat projection and the new policy used the engine bot entry point. Wall times varied with contention. The held-out run recorded 58 of 51,840 revised decisions above 20 ms, including one 257 ms outlier. Turn distributions differ across opponents. The new first move on a fresh order is more expensive than the old heuristic. Only public price curves are cached. Their 1,920 possible keys retain at most 240 KiB of floating-point data plus container overhead. The browser loads the solver and teaching module on demand for a bid comparison.
