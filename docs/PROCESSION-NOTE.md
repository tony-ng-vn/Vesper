# The Procession · The cost of trusting a report

You opened yesterday with a six. Today the player across from you may have heard about it. What happens if you open with **four** instead?

A five catches another six for three points. Your four catches that five for the same three points. In [two recorded exchanges](REPORTS.md), Noor and Silas each received a report of an opening six. The earlier adviser recommended five whenever consulted. Counting the chance of an ordinary shuffled five as well, Noor would lead with five **75.5%** of the time and Silas **58%**. The new adviser mixes several replies. Those chances fall to **19.54%** and **17.58%**.

## How much could you earn?

These are **your** expected match points per 100 duels against the named resident, with a win worth one and a draw half. You know which report reached them and how they use it. You see earlier reveals but never their current choice. Both versions use the [same ordinary Expert](PROCESSION.md) whenever the adviser passes.

| Your plan | Against Noor | Against Silas |
| --- | ---: | ---: |
| Best fixed order against the earlier advice | 84.3037 | 72.9330 |
| Best adaptive reply against the earlier advice | **85.5115** | **73.2830** |
| Best adaptive reply if the earlier advice just stops at the first miss | 72.0143 | 65.8992 |
| Best fixed order against the new advice | 51.9172 | 51.9235 |
| Best adaptive reply against the new advice | **52.0000** | **52.0000** |
| Repeat yesterday’s hand against the earlier advice | 3.3921 | 4.1111 |
| Repeat yesterday’s hand against the new advice | 11.1984 | 13.3611 |

Against the earlier advice you could commit in advance to **4, 2, 6, 5** against Noor or **4, 6, 8, 5** against Silas. Spend the remaining cards in any order. You could do even better by watching the reveals. After your opening four, play two against Noor unless she showed six or seven, in which case play three. Against Silas, play six unless he showed seven, in which case play eight.

Merely discarding the report after a miss leaves that opening four profitable. Under the new policy it earns 51.44 points per 100 against Noor and 51.04 against Silas. The strongest fixed order against both now starts **1, 2, 4**. The change costs the resident some wins against someone who repeats a hand exactly. The two examples measure vulnerability to deliberate play. They give no estimate of average season results or the value of a contract.

## How the resident uses a note

The note can predict the first four ranks, stopping at the first disagreement. The chance of consulting it starts at 72% for Noor and 52% for Silas. After each match with the forecast, multiply the starting chance by one plus the count of matches, up to 90%. The dealer uses one private draw for both the consultation and the sampled answer. If the resident passes, the ordinary player chooses as usual.

The [resident](../server/procession.js) starts with an allowance of 0.02 match points. Let **V** be the value of shuffling from here. For every possible rival card, value each reply by counting the possible pairings of the remaining cards. Mix replies to maximize the return against the predicted rank while protecting at least **V − B** against every rival rank, where **B** is the current allowance.

On a correct forecast, suppose the advised mixture earns **G** above V and the chance of consulting is **p**. The expected gain before the reveal is **pG**. The next allowance is at most **B + pG**, capped at 0.20. Subtracting that allowance from the expected continuation value **V + pG** leaves at least **V − B**, even if the rival changes course after seeing our card. A miss ends the note.

An opening 1, 2 or 8, 7 can also activate the ordinary streak reader, which has its own 0.02 allowance. To avoid spending that allowance twice, the note protects the full shuffled value against **1 and 8** at the opening, then against **2 after 1** or **7 after 8**. Once either pair appears, the ordinary player takes over. The resident reconstructs all of this from its own report and public reveals. No saved state changes.

## Reproduce the comparison

The [calculation](../scripts/procession-note.js) uses the [recorded hands](../public/report-hand.js) and the dealer’s scoring rule. It examines all 1,620 four-card prefixes that avoid the two public streaks. For the earlier advice it counts outcomes with integer weights and solves the best adaptive continuation at each reachable pair of hands, score difference and number of correct predictions. For the new advice a first disagreement makes all later orders equivalent outside a public streak.

A separate pass covers every continuation beginning with 1 or 8, including the public streaks. It visits 57,920 histories per report and accounts for 10,080 of the 40,320 fixed orders. The checks also price every possible second prediction after a reported 1 or 8 against every resident opening, 112 cases per weight. The mixed results use floating point with a tolerance of 10⁻⁸.

The [results](checks/procession-note.json) include all 401 choices of each best adaptive reply to the earlier advice. In each round the digits list the next rank in lexicographic order of the resident’s previous reveals. The [independent replay](../scripts/procession-note-check.js) plays those choices, the best fixed prefix and the repeated hand through the dealer. It enumerates every report draw interval and every possible ordinary reply, then checks the resulting integer totals.

```sh
node --test tests/procession-note.test.js tests/twelve-streams.test.js tests/report-hand.test.js
node scripts/procession-note.js > /tmp/procession-note.json
cmp docs/checks/procession-note.json /tmp/procession-note.json
node scripts/procession-note-check.js
```

The [published exercise](TWELVE.md#play-a-reported-opening) uses its original rank player **and** its original adviser. The offline option `--earlierRanks=1` restores both for those historical matches. The comparison above changes the advice alone.
