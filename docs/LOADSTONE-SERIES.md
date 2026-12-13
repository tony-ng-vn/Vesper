# Loadstone in the final · What is a draw worth?

You qualified above your rival for the final of edition III of The Twelve. You trail **5–6** in Loadstone with two weights left. Your 6 and 7 face 4 and 5. The limit is 11.

Both weights can win now. Only **6** guarantees at least a draw in the game.

| Your choice | Rival 4 | Rival 5 |
| --- | --- | --- |
| **6** | Draw | Win |
| **7** | Win | Draw on a last limit of 10 or 11, otherwise lose |

Against 4, your 6 puts you five ahead. The last pair is 7 against 5. It always overloads, so the rival gets five back. Against 5 your 6 also puts you five ahead, but your rival can only score four on the last turn.

Seven against 5 overloads immediately. You are six behind. You need the remaining 6 to beat the rival’s 4 just to draw. That pair fits on two of the six possible limits.

To set this up, both spend 1, 2 and 3 in order at limit 6. At limit 11 play 4 against 6. At limit 6 play 5 against 7. The [test](../tests/loadstone-series.test.js) reaches that position through the dealer and checks all 24 finishes.

## Now look beyond the table

In [the ordinary game](LOADSTONE.md), a draw is worth half a win. The best defence here mixes 6 and 7 in the ratio **5 to 3**. Choosing 6 every time lets the rival always reply with 4 for a draw. Mixing earns **11/16** of a match point on average against either reply.

The [programme](../public/programme.js) gives the title to the higher qualifier on equal series points. Two tables follow Loadstone, first Guild Marks and then Opal Exchange. Imagine that each will independently give either finalist a 50% chance to win outright. Then **drawing Loadstone is as good as winning it**. Either way you take the title unless you lose both later tables. If you lose Loadstone, you must win both.

In this case, play 6 every time. You keep a 75% chance of the title. Keeping the old 5-to-3 mix gives a rival who knows it a reason to choose 5. Your chance then falls to **62.5%**.

The two examples below change those assumptions. With a one-in-three chance each of winning, drawing and losing each later game, there is still a case for risking the 7. If you expect to lose Guild Marks and draw Opal Exchange for certain, only a win in Loadstone can secure the title.

| Assumption about the next two games | Title if you lose Loadstone | Title if you draw | Title if you win | How often to choose 6 here | Title with best play here |
| --- | ---: | ---: | ---: | ---: | ---: |
| Each a fair win or loss | 1/4 | 3/4 | 3/4 | Always | 3/4 |
| Win, draw and loss equally likely in each | 1/3 | 2/3 | 8/9 | 2/3 | 20/27 |
| Lose the second leg, draw the third | 0 | 0 | 1 | 1/2 | 1/2 |

All three are thought experiments. Results at the later tables may depend on the players, the draw, what each has learned and the live standings. The match can also end before the third game. The calculations respect that stopping rule. They do not estimate how often any scenario occurs.

## Check the odds

Call the title chances after a win, draw and loss W, D and L. Where winning helps, subtract L and divide by W − L. This makes a loss worth zero, a win worth one and a draw worth **a = (D − L) / (W − L)**.

If you choose 6 with probability p, your return against 4 is 1 − p + ap. Against 5 it is p + (1 − p)a/3. The first decreases or stays level as you play more sixes. The second increases. They meet at **p = (3 − a) / (6 − 4a)**. When a is 1 the second expression only reaches the first at p = 1.

## From the start of Loadstone

The table gives the **higher qualifier’s** title chance before the first limit is announced. In the middle column both players know the assumed odds and optimize for the title. In each outer column one seat follows the ordinary Expert policy throughout Loadstone. The other player knows that policy and can choose a best response before seeing the sealed choice.

| Future results | Higher seat uses ordinary Expert | Both adapt | Lower seat uses ordinary Expert |
| --- | ---: | ---: | ---: |
| Each a fair win or loss | 51.17% | 58.01% | 67.53% |
| Win, draw and loss equally likely in each | 61.47% | 63.23% | 64.96% |
| Lose the second leg, draw the third | 14.94% | 33.98% | 47.66% |

The first assumption can even put the two players on different openings with identical hands. At limit 11 one solution has the higher qualifier use 6 about 76% of the time. The lower qualifier uses 6 only 53% of the time and sometimes introduces a 2. With three equally likely outcomes in each later game, the difference in how often they open with 6 shrinks to about five percentage points.

The [calculation](../scripts/loadstone-series.js) enumerates the outcomes in each scenario using the programme’s series rule. It then solves all 411,822 decisions in that version of Loadstone. Equal hands and equal scores can now favour one seat. Both players are solved in their own orientation using opposite title objectives. Each local distribution is checked against every pure reply. The largest local discrepancy over the three scenarios was below 10⁻¹² in signed, rescaled utility. The [saved results](checks/loadstone-series.json) include both opening distributions at each public limit.

```sh
node --test tests/loadstone-series.test.js
node scripts/loadstone-series.js > /tmp/loadstone-series.json
cmp docs/checks/loadstone-series.json /tmp/loadstone-series.json
```

The tests send every one of the 27 sequences of possible results through the final handler, including the change of seats and an early finish. The model changes no game, opponent or season rules.
