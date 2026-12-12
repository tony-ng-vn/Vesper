# Two ways to win an argument

## Play before reading the solution

Open the field journal with **J**, find **Liar’s Dice** in the Death Room and walk to the table. Choose **Masterclass · The masked rival**. Test possible bids and rolls against both playbooks, then play a full first-to-two match. The first reveal asks who could have made those replies. Open **Read this bid** for a count of compatible rolls during play. Once you’ve identified the rival, compare your chance of winning a challenge with the odds if you had forgotten the earlier rounds. After the match, see a strong answer to the reply you faced. Change your opening to explore likely replies and test what happens if a fresh rival can sit down each round.

Amber and Onyx are the two league champions below. Only your first roll is set. The server keeps the rival choice private and uses the usual practice table, legal bids, fresh dice and scoring. The client can infer the rival from public evidence. You can resume an interrupted lesson. The lesson awards no pieces and creates no career entry, saved review or training export.

Try a first play without hints, then replay with the evidence open. Which decisions would you change? The [audit](../scripts/dice-study-audit.js) checks every legal exchange against both archives. When the first reveal identifies the rival, it changes the odds of challenging their next opening in **27,600 of 46,656** deals against Amber and **30,300** against Onyx. Whether a player learns to use that difference is a human playtest question.

## Try the opening that fooled a league rival

You roll **1, 2, 3** in Liar’s Dice. One evolved player opens with **one six**. Across the table are **1, 6, 6**. The other player raises to three sixes. A challenge wins. Start by showing any face actually in your hand and the same rival bids two sixes. Now the same challenge loses.

Neither player saw the other roll. The opening may have induced the rival to count a six the opener never held. It was a true claim about the combined dice, and it was a dangerous signal.

We kept both subsequent policies fixed and changed only the opening. Independent engine replay checked all 36 legal openings against all 216 ordered opposing rolls. These are the six bids of one die. No other opening won more than 174 rounds.

| Bid with 1, 2, 3 | Round wins |
| --- | ---: |
| One one, one two or one three | 90 of 216 each |
| One four, one five or one six | 174 of 216 each |

Try the same one-six opening against the very same rival with **4, 5, 6** of your own. It now wins just **36 of 216** rounds. Switch to one one and you win **120**. The opening works by changing what this particular rival does next. The opener is the final champion from seed `881683`, the responder from `470791`. The opener announces one six on every hand with three distinct faces. The responder's own opening on those hands is two of the highest face. The former scores **63.47%** across all starting rolls and both seats in complete matches. A player who learns its fixed policy can beat it **92.16%** of the time.

## Would you risk a guaranteed round to learn who is playing?

Your first roll is **1, 1, 1**. A fair coin secretly picked one of two league champions, `424331` or `931553`, to play the entire match. You know both strategies. Two ones is the only bid that can force a first-round win against this pair. A player optimizing the whole match opens with **one two**, a face missing from its hand.

| First bid | Round wins | Rival identified by the reveal | Match win chance | If told their identity after this round |
| --- | ---: | ---: | ---: | ---: |
| Two ones | 432/432 | 108/432 | 95.3561% | 96.8523% |
| One two | 431/432 | 408/432 | 96.6508% | 96.7617% |

Those scores assume the best follow-up play. After one two, challenging immediately wins **326** of the 432 first rounds. Take just the coach’s first suggestion and challenge the next raise, if any, and the count reaches **415**. In 227 cases the rival answers two twos. Try raising to three ones. Your own dice cover that bid.

The only loss on one two with best play comes when the first champion also rolls triple ones. The last column holds play through round one fixed and gives away the missing information at the reveal. This reverses the choice.

The reader filters possible rolls and styles after each opposing bid. At a challenge it can finally use both revealed rolls. In [one replay](../tests/doubt-information.test.js), the bids go one two, two twos, three ones, challenge. The rival shows 1, 1, 2 in one version and 2, 2, 3 in another. Next round, with the same roll of 2, 3, 4 against the same bid of two ones, the reader challenges in the first version and raises to two fours in the second.

[The offline search](checks/doubt-information.json) compared the round and match objectives across 21 pairs of fresh champions and 56 starting hands. In 67 of 1,176 cases, the match opening won fewer immediate rounds, learned the identity more often and lost its advantage under disclosure. This example had the largest match gain. It is a selected case. Across both seats and all hands against this pair, the reader scores 85.23%, a reader learning between rounds but optimizing one round at a time scores 85.20%, and a reader forgetting earlier rounds scores 83.31%.

With a fixed style, backward induction counts wins using exact integers. Even padding short matches with unused rolls gives only 2 × 46,656³ possible worlds per seat. We replayed all 36 openings across 432 first-round worlds for the example and tested both highlighted moves with the match policy. Another 16,384 engine matches checked the fixed and changing styles. When there is a 50% chance to redraw the rival from the fair coin between rounds, two ones becomes preferable again. Redrawing every round removes any advantage of remembering earlier rounds. The reader is a lab opponent. It relies on knowing the two candidate strategies.

## How the search works

Each population starts with 24 random vectors. Its 31 integer coefficients score a challenge and all legal raises using the bid, the actor’s face counts, the amount of support missing and whether the face repeats. No opening, bluff rate or challenge threshold is supplied. Sixty generations select for mean score, score against a mixture of rivals and worst result, weighted 45%, 35% and 20%. Children inherit, cross and mutate coefficients. A fresh entrant joins each generation. The best overall player and the strongest answer to the mixture enter the archive every fifth generation. Earlier opponents continue competing.

For each pair, the evaluator counts 56 unordered rolls per hand with multiplicities 1, 3 or 6, covering 46,656 equally likely ordered deals. It evaluates both starting roles. If a fixed policy wins a round with probabilities p and q in these roles, the first-to-two score when it starts is pq + p[p(1−q) + q(1−p)]. Swap p and q for the other seat. This calculation assumes fresh dice and unchanged policies across rounds. An independent engine test checks every distinct hand pairing in both roles for two generated policies.

Fourteen populations generated 18,497 vectors, counting repeats. The evaluator compared pairs 392,581 times, each covering 56 × 56 hand pairs in both roles. Those 2,462,268,032 weighted round traces are table lookups, separate from the direct engine tests below. Final archives contained 15–22 distinct behavior tables and 3–16 distinct opening strategies. Twelve archives contained a three-way cycle. In eight, at least one entry tied or beat every other entry and beat at least one. Cycles can still exist among the rest.

[The machine-readable study](checks/bluff-lab.json) retains the genomes, lineage checkpoints, seat-balanced champion matrices and historical mixtures. In seed `560477`, archive entry 2 beats 8 with **61.09%**, 8 beats 3 with **71.61%**, and 3 beats 2 with **64.55%**. A single rating loses that information. Each archive mixture uses 4,096 regret updates. Its `excess` is the best edge above half available *inside that archive*. Every archive put this edge under 0.003 percentage points. An outside counter can still do much better.

## What changed in Expert

Seven independently evolved champions joined a second training exercise. In each cycle of twelve updates, seven use self-play. The other five face the previous Expert, House, a best immediate opener, a historical champion and a player who optimizes against the current opening distribution. Over 576 updates, the learner computes action values backward, weights them by the probability of reaching the decision, accumulates positive regret and averages later play more heavily.

Expert reads its own three dice, the latest bid and one earlier public rank. It distinguishes an opening response, a raise repeating a face and an ordinary raise. The highest supported pair is preserved on openings where the single is lower. Conclusive evidence overrides training. The final table discards actions below 4% and raises above four of a face, keeps a legal fallback, and rounds relative weights to 1–15. The game still permits every legal bid up to six. Of 5,768 indexed distributions, 1,313 mix actions. No guest record, chat or model service is involved.

| Modeled match points | Previous Expert | New Expert |
| --- | ---: | ---: |
| Against House | 60.92% | 68.79% |
| Against seven fresh champions | 42.93% | 59.18% |
| First seat in self-play | 53.88% | 49.78% |
| Against a best response to the fixed policy | 9.89% | 31.36% |

The new policy scores **65.79%** head-to-head against its predecessor. The seven holdout populations were run after freezing the table. The new policy beats all seven, ranging from 51.29% to 62.29%. These are new opponents from the same strategy family. The previous policy model integrates independent continuous uniform bid noise at neutral resident settings. The new policy model reads back the deployed bytes.

The counter knows how the policy plays, never which opposing dice or random choice are present. For each public raise it reweights all surviving hidden hands by their likelihood of producing that raise. It optimizes one action per observable history and own roll. This numeric best-response search visits 5,105 posterior states against the new policy. It can still win **68.64%**. Fitting a stronger response to fixed low probes in development reduced that number slightly but cost several points against ordinary opponents. Merging older histories and rounding the table preclude any claim of full equilibrium.

## False Witness has a first-seat advantage

For a win worth one and a draw worth half, the first witness can secure **52.0380236273%** of a match point. The other player can cap that score at the same value. The roles alternate, but the final scores needed to win make the order matter. Swapping seats for a rematch is useful.

In one equilibrium, a witness opening on 1 or 2 always bluffs. The claim is 3, 4, 5, 6 or 7 with probabilities 29.00%, 32.88%, 20.85%, 11.97% and 5.30%. All higher starting numbers tell the truth. The challenger trusts claims up to three, mixes on 4–7 and challenges 8–9. Later decisions depend on both the lead and remaining rounds.

Let C be the witness’s continuation value if a bluff is caught, H the value of a challenged truth and Tⱼ the value of an accepted claim j. Each continuation changes the score, swaps the roles and complements the next player’s match points. For reports above a threshold k and below eight, a truthful report j can carry (H−Tⱼ)/(Tⱼ−C) units of bluff mass per truthful unit before the challenger prefers checking. Allocate that mass from lower numbers. At k, split the last unit if necessary. The rival can limit each profitable higher lie to Tₖ by trusting it with probability (Tₖ−C)/(Tⱼ−C). Reports of eight and nine can always be checked.

[The rational proof](../scripts/witness-proof.py) constructs a feasible allocation and independently maximizes over every legal report for every private number against an explicit response. The bounds meet exactly at all 225 reachable predecision positions. The opening fraction has a 17,459-bit denominator. [The engine check](../tests/witness.test.js) takes all 90 legal payoffs from live rules and brackets the floating-point implementation to within 10⁻¹², including both tie-breaks. Where telling the truth and getting caught leave identical prospects, a previous challenge to a low claim can change the bluff without lowering the guarantee.

One information leak also mattered. On an honest eight, Trust and Check both award eight and reveal the same number. The old bot could remember which button the rival pressed. That bit is now omitted from the evidence, including when deciding from earlier saves.

## Live-engine comparisons

Each comparison covers 4,096 paired scenarios, with 49,152 total matches and 516,106 legal decisions across the six comparisons. The seed was `105671`.

| Game | Previous Expert vs House | New Expert vs House | Change in percentage points [95% interval] | New vs previous Expert |
| --- | ---: | ---: | ---: | ---: |
| Liar’s Dice | 60.50% | 67.77% | +7.28 [+6.09, +8.46] | 65.88% |
| False Witness | 59.25% | 61.49% | +2.24 [+1.29, +3.19] | 54.92% |

The paired scenarios use independent deal and policy streams, rotating resident names and both seat assignments. One pair is one sample. Both versions receive the same corrected observation rules. Intervals are descriptive 95% normal intervals for the paired change, without multiple-comparison adjustment. All results are synthetic.

[Another 16,384 matches](checks/bluff-counter.json) replayed the two Liar’s Dice counters in the engine with neutral residents and a separate seed, `637413`. Using only its own dice and public history, the counter won **89.92%** against the previous Expert and **67.98%** against the new one, close to the model estimates of 90.11% and 68.64%.

## Reproduce locally

Use Node 24 and Python 3.9 or newer. The historical comparison imports JavaScript from a trusted local archive of the previous revision. Omit `--reference` and `--verify` for a current-only live comparison. No account or server is needed.

```sh
node --test --test-concurrency=1 tests/witness*.test.js tests/doubt*.test.js
node --test tests/dice-study.test.js
node scripts/dice-study-audit.js
# Disposable preview and Chromium in room view
node --test tests/dice-study-browser.js
python3 scripts/witness-proof.py
node scripts/doubt-train.js --verify
prior=$(mktemp -d)
git archive 7fe15bf -- package.json server 'public/*.js' | tar -x -C "$prior"
node scripts/bluff-lab.js --reference="$prior/server/bots.js" --verify=docs/checks/bluff-lab.json
node scripts/bluff-lab.js --counter=1 --reference="$prior/server/bots.js" --deals=637413 --pairs=4096 --verify=docs/checks/bluff-counter.json
node scripts/bluff-lab.js --rival=560477/8 --pairs=512
node scripts/doubt-information.js --verify=docs/checks/doubt-information.json
```

Use `--rival=881683` for a final champion, `--held=10873,41903` to evolve new rivals or `--output=study.json` to save a fresh league. The full byte check also depends on the local compression library.
