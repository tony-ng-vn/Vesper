import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { renewalDelay, seatRecovery } from '../public/renewal.js'
import { placeById, seatsAt } from '../public/life.js'
import { emptyHouse, house } from '../server/network.js'
import { receipts } from '../server/vault.js'

function pair() {
  const h = house(emptyHouse(), new Map())
  function enter(token) {
    const c = {
      emit(name, value) {
        if (name === 'state') this.s = structuredClone(value)
        if (name === 'welcome') this.token = value.token
      },
      send(verb, args = {}) {
        h.receive(c, { owner: c.user, verb, ...args })
      },
      renew() {
        h.disconnect(c)
        return enter(c.token)
      },
    }
    h.connect(c, { token })
    return c
  }
  const a = enter(),
    b = enter(),
    id = seatsAt('crown')[0].id
  a.send('move', { x: 0, z: 4, yaw: 0 })
  a.send('create', { game: 'crown', mode: 'private' })
  b.send('join', { code: a.s.lobby.key })
  a.send('sit', { id })
  a.send('act', { id: '7', key: a.s.match.key, rev: 0 })
  assert.equal(a.s.me.rest, id)
  assert.equal(a.s.match.sealed, '7')
  return { a, b, id }
}

test('100 simultaneous hosted admissions can spread renewals within the function budget', () => {
  const times = Array.from({ length: 100 }, (_, i) => renewalDelay(() => i / 100))
  assert.equal(new Set(times).size, 100)
  assert.ok(times.every((ms) => ms >= 38000 && ms < 47000))
})

test('an active guest may request the original chair once without changing the sealed move', () => {
  const { a, b, id } = pair()
  const rejoin = seatRecovery(),
    before = a.s,
    back = a.renew()
  const request = rejoin.request(before, back.s, true)
  assert.equal(request.id, id)
  back.send('sit', request)
  assert.equal(back.s.me.rest, id)
  assert.equal(back.s.match.sealed, '7')
  assert.equal(b.s.match.sealed, null)
  assert.equal(rejoin.request(before, back.s, true), null)
})

test('an occupant keeps the claimed chair and the returning guest gets a same-table substitute', () => {
  const { a, b, id } = pair()
  const before = a.s,
    back = a.renew()
  b.send('sit', { id })
  assert.equal(b.s.me.rest, id)
  back.send('sit', seatRecovery().request(before, back.s, true))
  assert.equal(b.s.me.rest, id)
  assert.notEqual(back.s.me.rest, id)
  assert.equal(placeById(back.s.me.rest).table, 'crown')
})

test('room view, walking, a manual stand and a changed owner, match, or seat veto automatic seating', () => {
  const { a } = pair(),
    before = a.s,
    back = a.renew()
  const rejoin = seatRecovery()
  assert.equal(rejoin.request(before, back.s, false), null)
  for (const change of [
    (s) => (s.me.id = 'other'),
    (s) => (s.match.key = 'other'),
    (s) => (s.match.id = 'veil'),
    (s) => (s.match.seat = 1),
    (s) => (s.match.over = true),
    (s) => (s.match = null),
    (s) => (s.season = {}),
  ]) {
    const next = structuredClone(back.s)
    change(next)
    assert.equal(rejoin.request(before, next, true), null)
  }
  // The stand command may be in flight when transport closes.
  rejoin.note('rise')
  rejoin.note('move')
  assert.equal(rejoin.request(before, back.s, true), null)
  rejoin.note('sit')
  assert.ok(rejoin.request(before, back.s, true))
})

test('preview envelopes are stable only for identical owner-bound snapshots, including pending reviews', () => {
  const db = emptyHouse(),
    v = receipts(randomBytes(32).toString('hex'))
  const p = { id: 'owner', token: randomBytes(24).toString('hex'), pieces: 3 }
  db.users[p.id] = p
  const blob = v.seal(db, p)
  assert.ok(blob === v.seal(db, p))
  p.pieces = 4
  assert.ok(blob !== v.seal(db, p))
  p.pieces = 3
  const again = v.seal(db, p)
  assert.ok(blob !== again)
  const oldToken = p.token
  p.token = randomBytes(24).toString('hex')
  const rotated = v.seal(db, p)
  assert.ok(again !== rotated)
  assert.equal(v.recover(emptyHouse(), oldToken, rotated), undefined)
  const pending = new Map([['part', { id: 'part', events: [] }]])
  const saved = v.seal(db, p, pending)
  assert.ok(saved !== rotated)
  assert.ok(saved === v.seal(db, p, pending))
  const owners = []
  v.recover(emptyHouse(), p.token, saved, (owner, r) => owners.push([owner, r.id]))
  assert.deepEqual(owners, [['owner', 'part']])
  pending.clear()
  assert.ok(saved !== v.seal(db, p, pending))
})
