import assert from 'node:assert/strict'
import { test } from 'node:test'
import { account, exercise, order, prior } from '../public/juno-bid.js'
import { finish } from '../public/juno-replay.js'
import { opalBuyer } from '../public/programme.js'
import { bot, play, start } from '../server/games.js'
import { opal } from '../server/opal.js'
import { keyed } from '../scripts/bot-tools.js'

function replay(mine, changed) {
  // The measured season has Iona (9) on the left and Juno (7) on
  // the right. The exercise puts the acting player first throughout.
  const rng = (...keys) => keyed(['twelve-league.2', 3340005, 3, ...keys])
  Math.random = rng('deal', 7, 1)
  const s = start('gems', ['Iona', 'Juno'])
  const streams = [9, 7].map((id) => rng('move', 7, 1, id))
  s.opalPriority = true
  s.skill = 'expert'
  s.prepared = s.names.map((name, i) => ({ game: 'gems', name, facts: [], draw: i ? -1 : 1 }))
  assert.deepEqual(
    s.lots.map((i) => ['Amber', 'Jade', 'Onyx'][i]),
    order,
  )
  const bids = finish(mine, changed)
  const expected = account(bids)
  assert.equal(expected.length, 8)
  assert.deepEqual(bids.slice(0, 5), prior)
  assert.equal(opalBuyer(bids), 0)
  while (!s.over) {
    const round = s.round
    if (round === 6) {
      assert.deepEqual(s.score, [4, 5])
      assert.deepEqual(s.money, [8, 4])
      assert.deepEqual(s.gems, [
        [2, 0, 0],
        [0, 2, 1],
      ])
      const decision = opal(s.lots.slice(5), 1).policy(4, 8, s.gems[1], s.gems[0])
      assert.equal(decision.expected, 0)
      assert.deepEqual([...decision.weights], [0, 0, 0, 0.5, 0.5])
    }
    for (const i of [0, 1]) {
      Math.random = streams[i]
      let move = bot(s, i)
      if (round === 6) {
        assert.equal(move, i ? '4' : '3')
        if (i) move = String(mine)
        else if (changed) move = '4'
      }
      assert.equal(move, String(bids[round - 1][1 - i]))
      assert(play(s, i, move))
    }
    const row = expected[round - 1]
    assert.deepEqual(row.score, [...s.score].reverse())
    assert.deepEqual(row.coins, [...s.money].reverse())
    assert(row.coins.every((n) => n >= 0))
  }
  return expected.at(-1).score
}
test('The third Jade reproduces the public bids and all ten branches through the actual dealer', () => {
  const saved = Math.random
  try {
    assert.deepEqual(
      [0, 1, 2, 3, 4].map((n) => replay(n, false)),
      [
        [5, 6],
        [5, 6],
        [5, 6],
        [8, 9],
        [10, 10],
      ],
    )
    assert.deepEqual(
      [0, 1, 2, 3, 4].map((n) => replay(n, true)),
      [
        [5, 5],
        [5, 5],
        [5, 5],
        [5, 5],
        [8, 9],
      ],
    )
  } finally {
    Math.random = saved
  }
})

test('Practice starts with five public lots and no result, then separates the replay from a changed bid', async () => {
  let screen
  const pair = (a, b) => a + b
  const identity = (x) => x
  const start = () =>
    exercise({
      show: (data) => {
        screen = data
      },
      button: identity,
      group: pair,
      txt: identity,
      hint: identity,
      split: pair,
      toast: assert.fail,
    })
  start()
  const first = screen
  assert.equal(prior.length, 5)
  assert.equal(screen.body.match(/aria-label="Bid /g).length, 5)
  assert.equal(screen.body.match(/<tr>/g).length, 6)
  assert.doesNotMatch(screen.body, /Iona bid|10–10|Mara|recorded|champion|advances/i)
  for (const invalid of ['switch', '0', 'bid-', 'bid-5', 'bid--1', 'bid-1.2', 'sign', 'next'])
    await screen.choose(invalid)
  assert.equal(screen, first)
  await screen.choose('bid-4')
  assert.match(screen.body, /10–10 · You advance/)
  assert.equal(screen.body.match(/<tr>/g).length, 9)
  assert.equal(screen.body.match(/aria-pressed="true"/g).length, 1)
  await screen.choose('switch')
  assert.match(screen.body, /8–9 · Iona advances/)
  await screen.choose('bid-3')
  assert.match(screen.body, /5–5 · You advance/)
  await screen.choose('switch')
  assert.match(screen.body, /8–9 · Iona advances/)
  assert.match(screen.body, /Juno bid 4 and drew/)
  start()
  assert.equal(screen.body, first.body)
})
