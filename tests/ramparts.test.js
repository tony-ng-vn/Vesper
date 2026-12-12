import assert from 'node:assert/strict'
import { test } from 'node:test'
import { view, play, start, bot } from '../server/games.js'
import { wallExchanges } from '../public/counterplay.js'
import { coach } from '../public/coach.js'
import { beginRecord, recordMove, playerRecord, completeRecord } from '../server/records.js'
import { seeded } from './fixtures.js'
import { dealWalls, maximumProof, checkProof, playWalls } from '../scripts/ramparts.js'

test('Every classic greedy pair is nonnegative through legal play', () => {
  for (let trial = 0; trial < 8; trial++) {
    const s = dealWalls(241213, trial)
    const { result, actions } = playWalls(s, 'classic', [1, 1], 241213, trial)
    assert(result >= 0)
    for (let i = 1; i < actions.length; i += 2)
      assert(s.value[actions[i - 1][1]] >= s.value[actions[i][1]])
  }
})

test('A certificate has to survive every same-value reply and honours the work limit', () => {
  const s = dealWalls(241213, 0)
  const v = view(s, 0)
  assert.equal(maximumProof(v, 0).forced, null)
  const p = maximumProof(v)
  assert(p.forced)
  assert(checkProof(s, p) > 0)
  p.policy.clear()
  assert.throws(() => checkProof(s, p))
})

test('Order and credit experiments stay offline and preserve the source board', () => {
  const s = dealWalls(241213, 1)
  const before = structuredClone(s)
  const { actions } = playWalls(s, 'snake', [2, 2], 241213, 1)
  assert.deepEqual(
    actions.slice(0, 8).map((a) => a[0]),
    [0, 1, 1, 0, 0, 1, 1, 0],
  )
  const { score } = playWalls(s, 'credit', [2, 2], 241213, 1)
  assert.equal(score[0] + score[1], 106)
  assert.deepEqual(s, before)
})

function review(s, action) {
  const users = { left: {}, right: {} }
  const m = { s, ids: Object.keys(users) }
  m.record = beginRecord(m, users)
  const owner = m.ids[s.turn]
  assert(recordMove(m, s.turn, String(action), 'human'))
  const r = playerRecord(completeRecord('test', m, users), owner)
  const [e] = r.events
  return { event: e, tip: coach(r, e) }
}

test('New Ramparts credits the highest edge neighbour, respecting every tie break', () => {
  const adj = [8, 6, 13, 1]
  for (let pos = 0; pos < 4; pos++) {
    const s = start('walls')
    assert.equal(view(s, 0).wallCredit, true)
    assert.deepEqual(s.score, [0, 1])
    assert.throws(() => maximumProof(view(s, 0)))
    adj.forEach((k, j) => (s.value[k] = j < pos ? 1 : 4))
    s.value[7] = 5
    const { event, tip } = review(s, 7)
    assert.equal(event.before.wallCredit, true)
    assert.deepEqual(event.after.score, [5, 5])
    assert.equal(s.b[adj[pos]], 2)
    const square = ['C2', 'A2', 'B3', 'B1'][pos]
    assert.equal(s.log[0], '○ B2 +5  ·  ● wall ' + square + ' +4')
    assert(tip.includes('The wall at ' + square + ' gave your rival 4.'))
    assert(tip.length < 170)
  }
})

test('Old saves still discard walls and use earlier rules and review', () => {
  const s = dealWalls(241213, 0)
  assert(play(s, 0, '7'))
  const restored = JSON.parse(JSON.stringify(s))
  const v = view(restored, 1)
  assert.match(v.previousRules, /closed tiles score nothing/)
  assert.equal(v.wallCredit, undefined)
  const { tip, event } = review(restored, v.actions[0].id)
  assert.equal(event.before.wallCredit, undefined)
  assert(!tip.includes('gave your rival'))
  assert.deepEqual(restored.score, [s.value[7], s.value[+v.actions[0].id]])
  assert.deepEqual(restored.log, [])
})

test('All two-turn margins and best replies match the legal game, including isolated tiles', () => {
  const s = seeded(809, () => start('walls'))
  const margin = (node, i) => node.score[i] - node.score[1 - i]
  let withReply = 0,
    withoutReply = 0
  while (!s.over) {
    const seat = s.turn,
      v = view(s, seat)
    const moves = wallExchanges({
      cells: v.cells.map((c) => c.text),
      legal: v.actions.map((a) => a.id),
    })
    if (s.round === 1 || s.round === 10 || moves.length < 6)
      for (const { pick, margin: gain, cost, reply, net } of moves) {
        const after = structuredClone(s)
        assert(play(after, seat, String(pick)))
        assert.equal(margin(after, seat) - margin(s, seat), gain)
        const rival = view(after, 1 - seat)
        if (!rival.actions.length) {
          withoutReply++
          assert.equal(cost, 0)
          assert.equal(net, gain)
          assert.equal(reply, undefined)
        } else {
          const responses = new Map(
            rival.actions.map(({ id }) => {
              withReply++
              const next = structuredClone(after)
              assert(play(next, 1 - seat, id))
              return [+id, margin(next, seat) - margin(s, seat)]
            }),
          )
          assert.equal(Math.min(...responses.values()), net)
          assert.equal(responses.get(reply), net)
        }
      }
    assert(play(s, seat, String(moves[0].pick)))
    const free = s.b.reduce((sum, x, k) => sum + (x === -1 ? s.value[k] : 0), 0)
    assert.equal(free + s.score[0] + s.score[1], 107)
  }
  assert(withReply > 1000 && withoutReply > 0)
  assert.notEqual(s.winner, -1)
})

test('All sampled credit experiments give the same scores as the retained house rule plus its start point', () => {
  for (let trial = 0; trial < 8; trial++) {
    const classic = dealWalls(241213, trial)
    const result = playWalls(classic, 'credit', [1, 1], 241213, trial)
    const s = start('walls')
    s.value = classic.value.slice()
    for (const [i, k] of result.actions) assert(play(s, i, String(k)))
    assert(s.over)
    assert.deepEqual(s.score, [result.score[0], result.score[1] + 1])
    assert.equal(s.winner, Number(s.score[1] > s.score[0]))
  }
})

function evaluate(s) {
  if (s.over) return s.score[0] - s.score[1]
  const values = view(s, s.turn).actions.map(({ id }) => {
    const next = structuredClone(s)
    assert(play(next, s.turn, id))
    return evaluate(next)
  })
  return s.turn === 0 ? Math.max(...values) : Math.min(...values)
}

test('Expert values both sides of every wall through the last six free tiles', () => {
  seeded(179, () => {
    for (let trial = 0; trial < 6; trial++) {
      const s = start('walls')
      while (!s.over) {
        const i = s.turn
        const moves = view(s, i).actions
        if (moves.length > 6) assert(play(s, i, moves[Math.floor(Math.random() * moves.length)].id))
        else {
          const value = evaluate(s)
          assert(play(s, i, bot(s, i, 'expert')))
          assert.equal(evaluate(s), value)
        }
      }
    }
  })
})

test('Taking a free three beats taking the last four on board 10', () => {
  const s = start('walls')
  s.value = dealWalls(217109, 10).value
  for (const pick of [24, 33, 31, 10, 6, 30, 21, 16, 26, 32, 7, 1, 13, 0, 19, 27, 29])
    assert(play(s, s.turn, String(pick)))
  assert.deepEqual(s.score, [45, 46])
  assert.equal(s.turn, 1)
  const margins = view(s, 1).actions.map(({ id }) => {
    const next = structuredClone(s)
    assert(play(next, 1, id))
    return [+id, -evaluate(next)]
  })
  assert.deepEqual(margins, [
    [3, -1],
    [4, -3],
    [5, -1],
    [9, -3],
    [22, -1],
    [35, 1],
  ])
  assert.equal(bot(s, 1, 'expert'), '35')
  const { tip } = review(s, 5)
  assert.match(tip, /F1 earned you 4.*E1 gave your rival 3.*F6.*from -2 to \+1/)
  assert(tip.length < 170)
})
