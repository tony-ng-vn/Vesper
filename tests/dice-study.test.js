import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '../scripts/doubt-evolve.js'
import { archivePair } from '../scripts/doubt-read.js'
import { hands } from '../scripts/doubt-game.js'
import { reply } from '../public/dice-books.js'
import { randomBytes } from 'node:crypto'
import { emptyHouse, house } from '../server/network.js'
import { tableArrival } from '../public/plan.js'
import { receipts } from '../server/vault.js'
import { forecast, notes, readClaim } from '../public/dice-study.js'
import { results, counters } from '../public/dice-findings.js'
import { studyMove } from '../server/dice-study.js'
import { start, play, view } from '../server/games.js'

const study = { mode: 'practice', game: 'doubt', study: true }
function guest(h, auth = {}) {
  const p = {
    reviews: [],
    emit(name, value) {
      if (name === 'state') this.state = structuredClone(value)
      if (name === 'welcome') this.token = value.token
      if (name === 'reviewSaved') this.reviews.push(value)
    },
    send(verb, opts = {}) {
      h.receive(this, { verb, ...opts })
    },
    sit(opts) {
      this.send('move', tableArrival(opts.game))
      this.send('create', opts)
    },
    act(id) {
      const { key, rev } = this.state.match
      this.send('act', { id, key, rev })
    },
  }
  h.connect(p, auth)
  return p
}

test('A preset study survives a cold save without publishing its rival or earning career credit', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const vault = receipts(randomBytes(32).toString('hex'))
  const db = emptyHouse(),
    h = house(db, new Map(), vault)
  const p = guest(h),
    stranger = guest(h)
  const profile = ({ ledger, pieces, wins, history, partner }) => ({
    ledger,
    pieces,
    wins,
    history,
    partner,
  })
  const before = profile(p.state.me)
  p.sit({ ...study, skill: 'expert', practiceSeat: 1 })
  const { key, seat, strip, partnerId, deadline } = p.state.match
  assert.deepEqual([seat, strip.map((d) => d.text), partnerId, deadline], [0, [1, 1, 1], null, null])
  assert.deepEqual(p.state.match.study, { calls: [] })
  assert.equal(p.state.match.skill, undefined)
  const m = db.matches[key]
  m.study.book = 0
  m.s.h[1] = [1, 1, 2]
  p.send('act', { key, rev: 0, id: '2', seat: 1 })
  assert.equal(m.s.rev, 0)
  p.act('2')
  p.send('act', { key, rev: 0, id: '4' })
  assert.deepEqual(p.state.match.study, { calls: [2] })
  assert.equal(stranger.state.match, null)
  const restored = emptyHouse(),
    next = house(restored, new Map(), vault)
  const a = guest(next, { token: p.token, receipt: p.state.receipt })
  assert.deepEqual(a.state.match, p.state.match)
  const advance = () => {
    t.mock.timers.tick(1000)
    next.tick()
  }
  advance()
  assert.deepEqual(a.state.match.study, { calls: [2, 8] })
  assert.deepEqual(readClaim(a.state.match), { honest: 16, total: 227 })
  a.act('13')
  advance()
  assert.deepEqual(a.state.match.study, { calls: [2, 8, 13, 0] })
  assert.deepEqual(notes(a.state.match).possible, [0])
  restored.matches[key].s.h = [
    [2, 3, 4],
    [3, 4, 5],
  ]
  advance()
  assert.deepEqual(a.state.match.study, { calls: [2, 8, 13, 0, 11] })
  a.act('check')
  assert.deepEqual(a.state.match.study, { calls: [2, 8, 13, 0, 11, 0], book: 0 })
  assert.equal(a.state.match.winner, 0)
  assert.deepEqual(profile(a.state.me), before)
  assert.equal(a.reviews.length, 0)
  assert.equal(next.completed.length, 0)
  const completed = guest(house(emptyHouse(), new Map(), vault), {
    token: a.token,
    receipt: a.state.receipt,
  })
  assert.deepEqual(completed.state.match, a.state.match)
  a.send('dismiss', { key })
  assert.equal(restored.matches[key], undefined)
})

test('An archived rival cannot replace another human or an ordinary practice partner', () => {
  const db = emptyHouse(),
    h = house(db, new Map())
  const a = guest(h),
    b = guest(h)
  a.sit({ ...study, mode: 'private' })
  b.send('join', { code: a.state.lobby.key })
  for (const p of [a, b]) assert.equal(p.state.match.study, undefined)
  assert.equal(db.matches[a.state.match.key].human, true)
  for (const opts of [
    { ...study, game: 'claim' },
    { ...study, study: 1 },
  ]) {
    const p = guest(h)
    p.sit(opts)
    assert.equal(p.state.match.study, undefined)
    assert.equal(p.state.match.skill, 'house')
  }
  const p = guest(h)
  p.sit(study)
  const key = p.state.match.key
  p.send('resign', { key })
  assert.deepEqual(p.state.match.study, { calls: [] })
  assert.equal(h.completed.length, 0)
})

test('Only public evidence can narrow the archive, even if both books agree', () => {
  for (const [roll, possible, total, honest] of [
    ['1 1 2', [0], 4, 1],
    ['2 2 3', [1], 22, 16],
    ['1 2 3', [0, 1], 26, 17],
  ]) {
    const v = {
      study: { calls: [2, 8, 13, 0, 7] },
      log: ['Revealed 1 1 1 / ' + roll + '  ·  Ivory scores'],
      strip: [2, 3, 4].map((text) => ({ text })),
      play: true,
    }
    assert.deepEqual(notes(v).possible, possible)
    assert.deepEqual(readClaim(v), { total, honest })
    assert.deepEqual(readClaim(v, true), { total: 26, honest: 17 })
  }
  assert.deepEqual(forecast(0, 2), { r: 8, count: 200 })
  assert.deepEqual(forecast(1, 2), { r: 12, count: 76 })
  assert.deepEqual(forecast(null, 2), { r: 8, count: 227 })
  assert.deepEqual(results[0][1], [431, 408, 9665])
  assert.deepEqual(results[0][6], [432, 108, 9536])
  assert(results[1][6][2] > results[1][1][2])
})

test('Following one coaching tip before challenging adds 89 first-round wins across 432 cases', () => {
  const challenge = { wins: 0, identified: 0 }
  const tip = { wins: 0, identified: 0 }
  for (const { dice, ways } of hands)
    for (const book of [0, 1])
      for (const row of [challenge, tip]) {
        const s = start('doubt')
        s.h = [[1, 1, 1], dice.slice()]
        const calls = []
        function act(id) {
          calls.push(Number(id) || 0)
          assert(play(s, s.turn, String(id || 'check')))
        }
        act(2)
        act(studyMove(view(s, 1), book))
        act(row === challenge ? 0 : counters[2]?.[calls[1]])
        if (s.round === 1) {
          act(studyMove(view(s, 1), book))
          if (s.round === 1) act(0)
        }
        assert.equal(s.round, 2)
        row.wins += ways * s.score[0]
        row.identified += ways * (notes({ study: { calls }, log: s.log }).possible.length === 1)
      }
  assert.deepEqual(challenge, { wins: 326, identified: 406 })
  assert.deepEqual(tip, { wins: 415, identified: 408 })
})

test('Both archived rivals play legal moves from every roll and public bid', () => {
  for (let last = 0; last <= 36; last++)
    for (let i = 0; i < 216; i++) {
      const s = start('doubt')
      if (last) assert(play(s, 0, String(last)))
      s.h[s.turn] = [1, 6, 36].map((k) => 1 + (Math.floor(i / k) % 6))
      const v = view(s, s.turn)
      for (const book of [0, 1]) {
        const id = studyMove(v, book)
        assert(v.actions.some((a) => a.id === id))
      }
    }
})

// These two small shipped books and their debrief must not drift away
// from the measured policies. The browser never requests the league.
test('The masked rivals and all 72 comparisons agree with the historical league', () => {
  const league = JSON.parse(readFileSync(new URL('../docs/checks/bluff-lab.json', import.meta.url)))
  const pair = [424331, 931553].map((seed, book) => {
    const archived = league.holdout.results.find((r) => r.seed === seed)
    const model = compile(archived.archive[archived.champion])
    for (const [i, hand] of hands.entries())
      for (let r = 0; r <= 36; r++) assert.equal(reply(book, hand.dice, r), model[i * 37 + r])
    return model
  })
  const graph = archivePair(...pair)
  for (const reset of [0, 1]) {
    const { opener, seat } = graph.train(reset)
    for (let r = 1; r <= 36; r++) {
      const bids = new Set()
      for (const { dice } of hands) for (const book of [0, 1]) bids.add(reply(book, dice, r))
      for (const response of bids) {
        if (!response) continue
        const table = start('doubt')
        table.h[0] = [1, 1, 1]
        const choose = seat(r)
        assert(play(table, 0, choose(view(table, 0))))
        assert(play(table, 1, String(response)))
        assert.equal(choose(view(table, 0)), String(counters[r]?.[response] || 'check'))
      }
      const { win, identified, score } = opener.inspect(0, r)
      assert.deepEqual(results[reset][r - 1], [
        Math.round(win * 432),
        Math.round(identified * 432),
        Math.round(score * 10000),
      ])
    }
  }
})
