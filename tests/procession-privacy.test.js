// In-memory peers. Exercise the real house command and projection path
// without opening sockets or touching any stored guest profile.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyHouse, house } from '../server/network.js'
import { tableArrival } from '../public/plan.js'
import { decisions, playerRecord } from '../server/records.js'
import { witnessReport } from '../server/accords.js'
import { coach } from '../public/coach.js'
import { atRoll } from './fixtures.js'

function join(h, token) {
  const peer = {
    emit(type, data) {
      if (type === 'state') this.state = structuredClone(data)
      if (type === 'welcome') this.token = data.token
    },
    send(verb, fields) {
      const { key, seat, rev } = this.state.match || {}
      h.receive(this, { verb, key, seat, rev, owner: this.user, ...fields })
    },
    rank(id, fields) {
      this.send('act', { id: String(id), ...fields })
    },
  }
  h.connect(peer, { token })
  return peer
}
function opening(other) {
  const db = emptyHouse(),
    h = house(db, new Map())
  const pair = [join(h), join(h)]
  const bystander = join(h)
  for (const p of pair)
    Object.assign(db.users[p.user], tableArrival('stairs'), { name: 'Seat 2', training: true })
  pair[0].send('create', { game: 'stairs', mode: 'private' })
  pair[1].send('join', { code: pair[0].state.lobby.key })
  const key = pair[0].state.match.key
  const observer = pair[1 - other],
    rival = pair[other]
  for (let k = 0; k < 3; k++) {
    if (k % 2) observer.rank(6 + k)
    rival.rank(8 - k)
    if (!(k % 2)) observer.rank(6 + k)
  }
  assert.equal(observer.state.match.rev, 3)
  assert.deepEqual(observer.state.match.score, [2, 2])
  assert.equal(bystander.state.match, null)
  return { db, h, pair, key, observer, rival, bystander }
}
function resume(previous) {
  const db = JSON.parse(JSON.stringify(previous.db)),
    h = house(db, new Map())
  return { db, h, pair: previous.pair.map((p) => join(h, p.token)) }
}
test('Both Procession seats keep only their own lock through an interrupted human turn and a replacement connection', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  for (const i of [0, 1])
    for (const card of ['1', '2', '3', '4', '5']) {
      const initial = opening(1 - i)
      const { observer, rival, key } = initial
      const visible = structuredClone(observer.state.match)
      const stored = initial.db.matches[key]
      const report = witnessReport('stairs', [5, 9], i, stored.s.recalled)
      rival.rank(card)
      assert.equal(rival.state.match.sealed, card)
      assert.equal(rival.state.match.actions.length, 0)
      assert.deepEqual(observer.state.match, visible)
      assert.deepEqual(witnessReport('stairs', [5, 9], i, stored.s.recalled), report)
      assert.equal(stored.record.events.at(-1).after, undefined)
      const { db, h, pair } = resume(initial)
      const m = db.matches[key]
      const guest = join(h, pair[i].token)
      assert.deepEqual(guest.state.match, visible)
      assert.equal(pair[1 - i].state.match.sealed, card)
      const original = structuredClone(m.s)
      pair[i].rank('4')
      pair[1 - i].rank(card === '1' ? '2' : '1')
      guest.rank('4', { seat: 1 - i })
      guest.rank('4', { owner: pair[1 - i].user })
      guest.rank('4', { rev: 2 })
      guest.rank('4', { key: 'other' })
      for (const id of ['0', ' 2', '02', '6', '7', '8', '2.0']) guest.rank(id)
      guest.send('act', { id: 2 })
      assert.deepEqual(m.s, original)
      assert.deepEqual(guest.state.match, visible)
      assert.equal(m.record.events.length, 7)
      guest.rank('2')
      assert.equal(m.s.rev, 4)
      assert.equal(m.record.events.length, 8)
      const event = m.record.events.at(-1)
      assert.equal(event.after.ruling.shown[i], 2)
      assert.equal(event.after.ruling.shown[1 - i], Number(card))
      assert(!('sealed' in event.before || 'pending' in event.before))
      assert.deepEqual(m.record.events.at(-2).after, event.after)
      guest.rank('1', { rev: 3 })
      assert.deepEqual(m.s.pending, [null, null])
      assert.equal(m.record.events.length, 8)
      assert.equal(initial.bystander.state.match, null)
    }
})

test('A concession or timeout with one outstanding lock never exports the concealed rank to the rival, report or training set', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  for (const i of [0, 1])
    for (const reason of ['timeout', 'resign-early', 'resign-late']) {
      let control
      for (const card of ['1', '2', '3', '4', '5']) {
        const { h, db, observer, rival, bystander, key } = opening(1 - i)
        rival.rank(card)
        if (reason === 'timeout') {
          t.mock.timers.tick(90001)
          h.tick()
        } else (reason === 'resign-early' ? rival : observer).send('resign')
        assert.equal(h.completed.length, 1)
        const [row] = h.completed
        const mine = playerRecord(row, observer.user)
        const locked = playerRecord(row, rival.user)
        assert.equal(playerRecord(row, bystander.user), null)
        assert.equal(mine.events.filter((e) => e.type === 'move').length, 3)
        const blind = locked.events.find((e) => e.type === 'move' && e.round === 4)
        assert.equal(blind.id, card)
        assert.equal(blind.after, undefined)
        assert.equal(coach(locked, blind), '')
        const training = Array.from(decisions(row))
        assert.equal(training.length, 6)
        assert(training.every((t) => t.observation.round < 4))
        const reports = [0, 1].map((j) =>
          witnessReport('stairs', [5, 9], j, db.matches[key].s.recalled),
        )
        const transcript = {
          score: mine.score,
          winner: mine.winner,
          shown: mine.events.map(({ type, id, before, after }) => ({ type, id, before, after })),
          training: training.map(({ match, ...entry }) => entry),
          reports,
        }
        if (control) assert.deepEqual(transcript, control)
        else control = transcript
      }
    }
})

test('A practice guest sees the same choices before and after an Expert silently commits', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  for (const draw of [0.05, 0.25, 0.8, 0.99]) {
    const db = emptyHouse(),
      h = house(db, new Map()),
      person = join(h)
    Object.assign(db.users[person.user], tableArrival('stairs'))
    person.send('create', { game: 'stairs', mode: 'practice', skill: 'expert' })
    const before = structuredClone(person.state.match)
    t.mock.timers.tick(750)
    atRoll(draw, () => h.tick())
    const m = db.matches[before.key]
    assert.equal(m.s.pending[1], String(1 + Math.floor(draw * 8)))
    assert.deepEqual(person.state.match, before)
    person.rank('4')
    assert.equal(person.state.match.ruling.shown[1], 1 + Math.floor(draw * 8))
  }
})
