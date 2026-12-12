import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, start, bot, games } from '../server/games.js'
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
test('Every ruleset records actual legal moves and final outcomes', () => {
  for (const id of Object.keys(games)) {
    const m = create(id, ['a', 'bot1'])
    const { s } = m
    for (let j = 0; j < 750 && !s.over; j++) {
      const i = active(s, 0) ? 0 : 1
      const choice = id === 'seven' ? solveSeven(s) : bot(s, i)
      assert.ok(recordMove(m, i, choice, i ? 'bot' : 'human'), id)
      const step = m.record.events.at(-1)
      assert.equal(step.seq, j + 1)
      assert.ok(step.before.legal.includes(choice))
    }
    assert.ok(s.over, id)
    const row = completeRecord('example', m, users)
    const data = [...decisions(row)]
    assert.ok(data.length && data.length === row.header.moves, id)
    assert.equal(JSON.stringify(data).includes('PrivateName'), false)
    assert.deepEqual(data[0].finalScore, s.score)
    assert.equal(data[0].observation.pending, undefined)
  }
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
function solveSeven(s) {
  let target = seq49.map(
    (k) => 1 + 7 * ((Math.floor(k / 7) + k - 3 + 7) % 7) + ((Math.floor(k / 7) + 2 * k + 1) % 7),
  )
  let j = target.findIndex((v, k) => s.b[k] !== v)
  return String(s.first == null ? j : s.b.indexOf(target[j]))
}
const seq49 = Array.from({ length: 49 }, (_, i) => i)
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
