import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decide } from '../server/bots.js'
import { coach } from '../public/coach.js'
import { lesson } from '../public/patterns.js'
import { seeded, solveSeven } from './fixtures.js'
import { active, start, view, catalog } from '../server/games.js'
import {
  checkpoint,
  beginRecord,
  recordMove,
  playerRecord,
  completeRecord,
  decisions,
} from '../server/records.js'
import { receipts } from '../server/vault.js'
const users = { a: { training: true }, b: { training: false } }
function create(id, ids = ['a', 'b']) {
  const m = {
    ids,
    s: start(
      id,
      ids.map((_, i) => 'PrivateName' + i),
    ),
  }
  m.record = beginRecord(m, users)
  return m
}
// The same complete legal trajectory checks policy purity, the training
// export and both players’ reviews. The direct bot vs dealer differential
// stays independent in dealer.test.js, including its random draws.
const solved = new Set([
  'relay',
  'eclipse',
  'maze',
  'order',
  'cipher',
  'lock',
  'tour',
  'seven',
  'route',
  'constellation',
])
function checkReview(row, owner) {
  const r = playerRecord(row, owner)
  assert.deepEqual(
    r.events,
    row.body.events.filter((e) => e.seat === r.seat),
    r.game,
  )
  const snapshot = JSON.stringify(r)
  const id = r.game
  for (const [index, event] of r.events.entries()) {
    const tip = coach(r, event, index)
    assert.equal(typeof tip, 'string', id)
    assert.doesNotMatch(tip, /\b(?:undefined|Infinity|NaN)\b|[<>]|\[object/, id)
    assert.ok(tip.length < 170, id + ' ' + tip)
    const prefix = { ...r, events: r.events.slice(0, index + 1) }
    assert.equal(tip, coach(prefix, event, index), id)
    if (event.after?.answer !== undefined) assert.ok(lesson(id, event) || tip, id)
    if (id === 'cube') assert.match(tip, /point/)
  }
  assert.equal(JSON.stringify(r), snapshot, id)
}
for (const level of ['relaxed', 'house', 'expert'])
  test(level + ' · all games choose legal moves and preserve private reviews', () => {
    const multiplayer = level === 'expert'
    const players = multiplayer ? { a: { training: true }, b: { training: true } } : users
    seeded(20261212, () => {
      for (const { id } of catalog()) {
        const s = start(id, ['PrivateName0', 'PrivateName1'])
        s.skill = level
        const m = { s, ids: ['a', multiplayer ? 'b' : 'bot1'], human: multiplayer }
        m.record = beginRecord(m, players)
        for (let j = 0; j < 650 && !s.over; j++) {
          const i = active(s, 0) ? 0 : 1,
            v = view(s, i)
          const snapshot = JSON.stringify(s)
          const choice = decide(v, level, s.recalled, id === 'pact' ? s.history : undefined)
          assert.equal(JSON.stringify(s), snapshot, id)
          assert.equal(v.skill, level)
          if (!v.actions.some((a) => a.id === choice))
            assert.fail(JSON.stringify([level, id, i, choice, v]))
          const source = players[m.ids[i]] ? 'human' : 'bot'
          assert.ok(recordMove(m, i, choice, source), id)
          const event = m.record.events.at(-1)
          assert.equal(event.seq, j + 1, id)
          assert.equal(event.id, choice, id)
          assert.deepEqual(
            event.before.legal,
            v.actions.map((a) => a.id),
            id,
          )
        }
        assert.ok(s.over, id)
        if (id === 'cube') {
          assert.deepEqual(s.course.at, [24, 24])
          assert.equal(s.round, 8)
          assert.equal(m.record.events.length, 16)
        }
        if (solved.has(id)) assert.equal(s.winner, 0, id)
        const row = completeRecord('example', m, players)
        const data = [...decisions(row)]
        assert.ok(data.length && data.length === row.header.moves, id)
        assert.equal(JSON.stringify(data).includes('PrivateName'), false, id)
        assert.deepEqual(data[0].finalScore, s.score, id)
        for (const [index, sample] of data.entries()) {
          const e = row.body.events[index]
          assert.equal(sample.action, e.id, id)
          assert.equal(sample.seat, e.seat, id)
          assert.equal(sample.seq, e.seq, id)
          for (const key of ['pending', 'names', 'answer', 'reveal'])
            assert.ok(!(key in sample.observation), id)
        }
        for (const owner of m.ids) if (players[owner]) checkReview(row, owner)
      }
    })
  })
test('Sealed actions, participant access, duplicate rejection, opt-in and private hands', () => {
  const m = create('crown')
  assert.equal(recordMove(m, 0, '20', 'human'), false)
  assert.equal(recordMove(m, 0, '6', 'human'), true)
  assert.equal(recordMove(m, 0, '1', 'human'), false)
  assert.equal(m.record.events.length, 1)
  assert.equal(m.record.events[0].after, undefined)
  assert.equal(recordMove(m, 1, '4', 'human'), true)
  const row = completeRecord('key', m, users)
  assert.deepEqual(
    row.body.events.map((e) => e.after.score),
    [
      [3, 0],
      [3, 0],
    ],
  )
  assert.deepEqual(
    row.body.events.map((e) => e.before.score),
    [
      [0, 0],
      [0, 0],
    ],
  )
  const mine = playerRecord(row, 'a')
  assert.equal(mine.events.length, 1)
  assert.equal(mine.events[0].id, '6')
  assert.deepEqual(mine.events[0].after.reveal.ranks, [6, 4])
  assert.equal(playerRecord(row, 'stranger'), null)
  // Unsealed legacy imports can contain a damaged event or a stale
  // unfiltered list on the header. Neither belongs in the guest response.
  const damaged = {
    ...row,
    header: { ...row.header, events: row.body.events },
    body: { events: [null, ...row.body.events, { seat: '0' }, { seat: 2 }] },
  }
  assert.deepEqual(playerRecord(damaged, 'a'), { ...mine, partial: true })
  assert.equal(playerRecord({ ...damaged, body: undefined }, 'a').events, undefined)
  assert.equal(playerRecord({ ...damaged, owners: 'a' }, 'a'), null)
  assert.equal(playerRecord({ ...damaged, body: {} }, 'a'), null)
  const train = [...decisions(row)]
  assert.equal(train.length, 1)
  assert.equal(train[0].seat, 0)
  assert.equal(train[0].delta, 3)
  assert.ok(!('pending' in train[0].observation))
  assert.ok(!('reveal' in train[0].observation))
  assert.ok(!('owners' in train[0]))
})
test('Eight-seat commitments wait for every player and resolve together', () => {
  const m = create('crown', ['a', 'b', 'bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6'])
  for (let k = 0; k < 8; k++) {
    assert.equal(
      m.record.events.some((e) => e.after),
      false,
    )
    assert.ok(recordMove(m, k, k === 0 ? '7' : '1', k < 2 ? 'human' : 'bot'))
  }
  assert.ok(m.record.events.every((e) => e.after.score[0] === 3))
})
test('Long board history remains recoverable in a preview receipt', () => {
  const m = create('seven', ['a', 'bot1'])
  const p = { id: 'a', token: 'a'.repeat(48), match: 'x' }
  const vault = receipts('a'.repeat(64))
  while (!m.s.over && m.record.events.length < 300) recordMove(m, 0, solveSeven(m.s), 'human')
  const blob = vault.seal({ matches: { x: m }, seasons: {}, lobbies: {} }, p)
  assert.ok(blob.length < 60000, blob.length)
  assert.ok(vault.recover({ users: {}, matches: {}, seasons: {}, lobbies: {} }, p.token, blob))
})
test('Preview checkpoints keep 1,024 decisions ordered across repeated server restarts', () => {
  let m = create('seven', ['a', 'bot1'])
  const p = { id: 'a', token: 'a'.repeat(48), match: 'session' }
  const vault = receipts('a'.repeat(64))
  const archived = new Map()
  for (let j = 0; j < 1024; j++) {
    assert.ok(recordMove(m, 0, String((j * 17) % 49), 'human'))
    const part = checkpoint(m, p.id)
    if (!part) continue
    archived.set(part.id, part)
    const blob = vault.seal({ matches: { session: m }, seasons: {}, lobbies: {} }, p)
    assert.ok(blob.length < 60000)
    const restored = { users: {}, matches: {}, seasons: {}, lobbies: {} }
    assert.ok(vault.recover(restored, p.token, blob))
    m = restored.matches.session
  }
  const r = playerRecord(completeRecord('session', m, users), 'a')
  const all = r.parts.flatMap((id) => archived.get(id).events).concat(r.events)
  assert.equal(r.moves, 1024)
  assert.equal(all.length, 1024)
  all.forEach((e, i) => {
    assert.equal(e.seq, i + 1)
    assert.equal(e.id, String((i * 17) % 49))
  })
})

test('Private notices keep the right seat, ranks and complete endgame under ambiguous names', () => {
  for (const names of [
    ['1', '2'],
    ['Mira', 'Mira'],
    ['Mira', 'a'],
    ['Seat 2', 'Seat 1'],
  ]) {
    const m = create('stairs')
    m.s.names = names
    const cards = [1, 1, 2, 2, 3, 3, 4, 5, 5, 7, 6, 8, 7, 4, 8, 6]
    for (const [j, card] of cards.entries()) {
      assert(recordMove(m, j % 2, String(card), 'human'))
      if (j === 1) assert.equal(view(m.s, 0).log[0], 'R1  ·  ' + names.join(' 1  ·  ') + ' 1')
    }
    const r = playerRecord(completeRecord('rounds', m, users), 'a')
    assert.equal(r.events[0].after.note, 'R1  ·  Seat 1 1  ·  Seat 2 1')
    assert.match(coach(r, r.events[6]), /win by 3.*lose by 2/)
  }

  const q = create('tower')
  q.s.names = ['Answer', '1']
  const answer = q.s.answer
  assert(recordMove(q, 1, answer, 'human'))
  assert(recordMove(q, 0, answer, 'human'))
  assert.equal(q.record.events[1].after.note, 'Answer  ' + answer + '    /    ' + answer + '  ·  ' + answer)

  const m = create('crown', ['a', 'b', 'x', 'y'])
  m.s.names = ['1', 'Seat 1', 'Kim', 'Kim']
  for (const [i, card] of ['3', '4', '5', '7'].entries()) assert(recordMove(m, i, card, 'human'))
  assert.equal(view(m.s, 0).log[0], 'R1  ·  1 3  ·  Seat 1 4  ·  Kim 5  ·  Kim 7   /   Kim +3')
  assert.equal(
    m.record.events[0].after.note,
    'R1  ·  Seat 1 3  ·  Seat 2 4  ·  Seat 3 5  ·  Seat 4 7   /   Seat 4 +3',
  )
})

test('Repeated identical log lines survive the six-line limit without attaching to quiet actions', () => {
  const m = create('draw')
  m.s.names = ['Sam', 'Sam']
  for (let j = 0; j < 8; j++) {
    m.s.deck = [2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 1]
    assert(recordMove(m, j % 2, 'roll', 'human'))
    assert.equal(m.record.events.at(-1).after.note, undefined)
    assert(recordMove(m, j % 2, 'bank', 'human'))
    assert.equal(m.record.events.at(-1).after.note, 'Seat ' + (1 + (j % 2)) + ' banked 1')
  }
  assert.deepEqual(m.s.log, Array(6).fill('Sam banked 1'))
})
