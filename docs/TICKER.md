# The Ticker · What is a warrant worth?

Three firms post 2, 5 and 9. The five looks unremarkable until you think about what the other seat will try. A 9 loses its entire return to a backed 2. A 5 beats that same 2 by three. The 9 in turn beats the 5 by four. You can catch a 9 three times at most. Each attempt uses a warrant, even a miss. If both choose 2, both get one point and each who can spend a warrant does.

Try this position before the final bell. You are ten points behind. You have a warrant, your rival has none. A 9 against an unprotected 2 would gain fourteen, enough to win, but a 9 against a 5 gains only eight. A 2 against a 9 would swing twenty-two. If the rival chooses 5, no play can catch them. In this position 5 is the safe defence, even though it pays less than 9.

## Why the last day doubles

In the original hidden-price edition, once a quote repeated on day four, buying the 9 maximized that day's margin against all three choices. The [old calculation](../scripts/table-values.js) is retained for old saves. Uniform choices through day three followed by all nines yielded 744 draws in 5,832 equally weighted cases. New games post the prices from the beginning. The identity of the high firm changes, but every price is always available.

The following are probabilities under the specified two-sided policy, computed by traversing the state graph. “Fixed last day” means all nine pairs of choices give the same win, draw or loss. “Opening” lists the chances of buying 2, 5 and 9. These figures do not measure how much people enjoy a game.

| Conditions | Opening | Draw | Fixed last day |
| --- | --- | ---: | ---: |
| Public prices, no warrants | 0 / 0 / 100% | 100% | 0% |
| One warrant | 35 / 4 / 61% | 63.20% | 20.17% |
| Two warrants | 23 / 27 / 50% | 10.05% | 48.67% |
| Three warrants | 24 / 45 / 31% | 4.59% | 51.56% |
| Four warrants | 25 / 53 / 22% | 3.98% | 45.93% |
| Three, double the last three days | 22 / 38 / 40% | 2.35% | 34.25% |
| **Three, double the final day** | **23 / 42 / 34%** | **4.19%** | **17.72%** |
| Three, triple the final day | 22 / 41 / 37% | 2.88% | 6.90% |

With no warrants, both policies select nine every day. They draw but either person can still choose to lose. So a low fixed percentage alone is a poor goal. We favoured the double bell because it retains a reason to save warrants, gives each choice more than a fifth of openings, and caps the last swing at 22. A triple bell lets the last move erase a 32-point lead. Split first, round down, then double. Two nines on day nine pay eight each.

## The decision model

Only days remaining, the score difference and both warrant counts affect the optimal match result. Use the final sign of the difference for the payoff. Work backwards over simultaneous choices. At each state, mix three moves against all three responses. If every combination leads to the same continuation value, optimize today's point margin. When both warrants are exhausted always buy the 9. A dealer test checks every price ordering, both seats, resource use, a saved commitment and the outcome of each reveal. The independent test recurs over 3,264 nonterminal states and checks both lower and upper policy bounds to a tolerance of one billionth. This is a numerical certificate for the policy and payoff model, not a prediction of a particular match.

## Reproduce

Run `node --test tests/market.test.js tests/table-values.test.js` and `node scripts/market-study.js --count=2000`. The latter enumerates ten variants then alternates the focal seat, beginning at seed 827471. At the revision introducing the new rules, Expert won 1,526 of 2,000 games against a rival always buying 9, 966 against a rival always buying 5, and 1,278 against a uniformly random rival. It won 1,010 and drew 87 against House. In mirrors the two seats shared 72 draws. A strategy that protects against the best response does not necessarily punish a predictable player.

The public review uses only today's displayed prices, warrant counts, chosen order and the completed round. The original rules and their price-discovery notes remain available on historical games. The narrated demonstration teaches the new game.
