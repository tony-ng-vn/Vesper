import { test } from 'node:test'
import assert from 'node:assert/strict'
import { starDeals } from '../server/star-deals.js'
import { starRoutes } from '../public/stars.js'
import { start, view, play, bot } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import { card, deal, survey, checkDeal } from '../scripts/constellation.js'
import { classicStars } from './fixtures.js'

const lesson = () => deal(starDeals.findIndex((row) => card(row) === 'C1-A3/A1-D4'))
const sun = [3, 4, 9, 14, 19, 24, 23, 22, 17, 12, 11, 10]
const users = { left: {}, right: {} }
function record(s, path) {
  const m = { s, ids: Object.keys(users), human: true }
  m.record = beginRecord(m, users)
  for (const k of path) assert(recordMove(m, s.turn, String(k), 'human'))
  const log = completeRecord('stars', m, users)
  return m.ids.map((id) => playerRecord(log, id))
}
const tip = (r, i = -1) => coach(r, r.events.at(i))

test('Every layout gives both partners choices, traps and a shortest joint finish', () => {
  assert.equal(starDeals.length, 208)
  assert.equal(new Set(starDeals.map(card)).size, 208)
  const reports = starDeals.map((_, i) => checkDeal(i))
  assert.equal(reports.filter((r) => r.shared > r.alone).length, 84)
  assert.equal(reports.filter((r) => r.direct).length, 74)
  assert.equal(reports.filter((r) => r.badStart).length, 38)
  assert.equal(
    reports.reduce((s, r) => s + r.solutions, 0),
    247392,
  )
})

test('All five shortest sun routes on the lesson chart would strand the second partner', () => {
  const r = survey([2, 10, 0, 18])
  assert.deepEqual([r.alone, r.short, r.shortGood, r.shared, r.best], [4, 5, 0, 12, 18])
  assert.deepEqual([r.suns, r.viable, r.solutions], [617, 42, 204])
  const s = lesson()
  assert.equal(view(s, 0).hint, 'Suns  ·  C1 to A3')
  assert.equal(view(s, 1).play, false)
  assert.deepEqual(view(s, 1).cells, view(s, 0).cells)
  assert.equal(bot(s, 0), '3')
  const [a] = record(s, sun)
  assert.equal(view(s, 1).hint, 'Moons  ·  A1 to D4')
  assert.equal(s.pos, 0)
  assert.match(tip(a, 0), /5 more steps.*at least 11/)
  assert.match(tip(a), /2 routes.*A1 to D4/)
  const next = starRoutes(s.b, s.pos, 1)
  assert.equal(next[1].count, 1)
  assert.equal(next[5].count, 1)
})

test('Each pair can still connect alone when the same square is needed twice', () => {
  const [left] = record(lesson(), [1])
  assert.match(tip(left), /B1 left both pairs needing B2.*D1.*160/)
  const old = start('constellation')
  classicStars(old)
  const [legacy] = record(old, [1, 2, 7, 12, 17, 16])
  assert.match(tip(legacy), /B4 left both pairs needing B5.*D4.*32/)
})

test('Second-player review prices a detour using only that player’s current board', () => {
  for (const opening of [1, 5]) {
    for (const win of [true, false]) {
      const s = lesson()
      const [, moon] = record(s, [...sun, opening, 6, ...(win ? [7, 8, 13, 18] : [6 - opening])])
      assert(s.over)
      assert.equal(s.winner, win ? 0 : 1)
      assert.equal(moon.events[0].seat, 1)
      assert.match(tip(moon, 0), /1 route to the second moon/)
      assert.match(tip(moon), win ? /Both pairs are connected/ : /C2 would have kept 1 way/)
    }
  }
})

test('A previously saved route retains its endpoints across the handoff', () => {
  let s = start('constellation')
  classicStars(s)
  for (const k of [1, 2, 3, 4, 9, 14, 19, 10, 15, 20, 21, 22, 23, 24]) {
    s = JSON.parse(JSON.stringify(s))
    assert(play(s, s.turn, String(k)))
  }
  assert.equal(s.winner, 0)
  assert.deepEqual(s.score, [7, 7])
})
