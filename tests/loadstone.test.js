import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { start, play, playBot, view, bot } from '../server/games.js'
import { key, loadstone } from '../server/loadstone.js'
import { valueAt } from '../server/loadstone-book.js'
import { rankPayoffs } from '../server/bots-duels.js'
import { mixture } from '../server/bots-mix.js'
import { solve } from '../scripts/loadstone-book.js'
import { atRoll } from './fixtures.js'

const report = JSON.parse(readFileSync(new URL('../docs/checks/loadstone.json', import.meta.url)))
const ranks = [1, 2, 3, 4, 5, 6, 7]
const close = (a, b) => assert(Math.abs(a - b) < 1e-8, a + ' vs ' + b)

test('All attainable Loadstone positions recover their stored values. Every opening protects half a point', () => {
  const { keys, ids, values } = solve()
  assert.deepEqual(
    keys.map((s) => s.size),
    [57, 2341, 16701, 32695, 15035, 1789, 75, 1],
  )
  assert.equal(ids.length, 12002)
  for (const id of ids) assert.equal(valueAt(id), Math.round(values[id] * 1e9) / 1e9)
  assert.equal(valueAt(key(127, 127, 0)), undefined)
  assert.equal(report.limits, 411822)
  assert(report.worstGap < 1e-8 && report.worstLimitLoss < 1e-7)
  assert.equal(report.openings.length, 6)
  for (const row of report.openings) {
    const p = loadstone(ranks, ranks, 0, row.limit, valueAt)
    const earlier = mixture(rankPayoffs(ranks, ranks, 0, row.limit, true)).policy
    p.forEach((x, i) => close(x, row.expert[i]))
    earlier.forEach((x, i) => close(x, row.earlier[i]))
    const old = []
    for (const reply of ranks) {
      let average = 0,
        before = 0
      for (const mine of ranks) {
        const s = start('weights')
        s.limit = row.limit
        assert(play(s, 0, String(mine)) && play(s, 1, String(reply)))
        const child = key(127 - 2 ** (mine - 1), 127 - 2 ** (reply - 1), s.score[0] - s.score[1])
        const value = (1 + values[child]) / 2
        close(row.points[mine - 1][reply - 1], value)
        average += p[mine - 1] * value
        before += earlier[mine - 1] * value
      }
      assert(average >= 0.5 - 1e-8)
      old.push(before)
    }
    close(Math.min(...old), row.afterOne)
    assert.equal(old.indexOf(Math.min(...old)) + 1, row.counter)
  }
  const nine = report.openings[3]
  assert(nine.earlier[4] > 0.97 && nine.counter === 1 && nine.afterOne < 0.35)
})

test('Opening at limit 11 can spend 1, 6 or 7. The sealed rival weight never affects the selection', () => {
  for (const seat of [0, 1]) {
    const s = start('weights')
    s.limit = 11
    s.skill = 'expert'
    for (const [draw, card] of [
      [0.2, '1'],
      [0.5, '6'],
      [0.97, '7'],
    ]) {
      assert.equal(
        atRoll(draw, () => bot(s, seat)),
        card,
      )
      for (const rank of ranks) {
        const copy = structuredClone(s)
        assert(play(copy, 1 - seat, String(rank)))
        const seen = view(copy, seat)
        assert(!seen.recalled)
        assert.equal(
          atRoll(draw, () => bot(copy, seat)),
          card,
        )
        assert(atRoll(draw, () => playBot(copy, seat)))
        assert.equal(copy.recalled[0][seat], Number(card))
      }
    }
  }
})

test('The fifth reveal can leave a 4 that beats either weight now but must still be mixed with 3', () => {
  const s = start('weights')
  for (const [t, a, b] of [
    [7, 1, 2],
    [10, 6, 3],
    [10, 2, 4],
    [9, 5, 7],
    [9, 7, 6],
  ]) {
    s.limit = t
    assert(play(s, 0, String(a)) && play(s, 1, String(b)))
  }
  s.limit = 8
  s.skill = 'expert'
  assert.deepEqual(s.score, [11, 12])
  assert.deepEqual(s.hands, [
    [3, 4],
    [1, 5],
  ])
  const totals = s.hands[0].map((a) =>
    s.hands[1].map((b) => {
      let points = 0
      for (let limit = 6; limit <= 11; limit++) {
        const copy = structuredClone(s)
        assert(play(copy, 0, String(a)) && play(copy, 1, String(b)))
        if (a === 4) assert.equal(copy.score[0], 15)
        copy.limit = limit
        assert(playBot(copy, 1) && playBot(copy, 0))
        assert(copy.over)
        points += copy.winner < 0 ? 0.5 : Number(copy.winner === 0)
      }
      return points
    }),
  )
  assert.deepEqual(totals, [
    [3, 0],
    [2, 6],
  ])
  // Weighting the rows 4:3 holds either column to 3/7. Weighting the
  // columns 6:1 holds either row to the same value.
  const p = loadstone(...s.hands, -1, 8, valueAt)
  const q = loadstone(s.hands[1], s.hands[0], 1, 8, valueAt)
  close(p[0], 4 / 7)
  close(q[0], 6 / 7)
  for (let i = 0; i < 2; i++) {
    close((totals[0][i] * p[0] + totals[1][i] * p[1]) / 6, 3 / 7)
    close((totals[i][0] * q[0] + totals[i][1] * q[1]) / 6, 3 / 7)
  }
  assert.equal(
    atRoll(0.56, () => bot(s, 0)),
    '3',
  )
  assert.equal(
    atRoll(0.58, () => bot(s, 0)),
    '4',
  )
})

test('Incomplete earlier play keeps a legal fallback, with no reconstruction of hidden choices', () => {
  const s = start('weights')
  assert(play(s, 0, '3') && play(s, 1, '6'))
  delete s.recalled
  for (const seat of [0, 1]) {
    const choice = bot(s, seat, 'expert')
    assert(view(s, seat).actions.some((a) => a.id === choice))
  }
  assert.equal(loadstone([2, 3], [4], 0, 8, valueAt), undefined)
  assert.equal(
    loadstone(ranks, ranks, 0, 8, () => undefined),
    undefined,
  )
})
