import assert from 'node:assert/strict'
import test from 'node:test'
import { house, emptyHouse } from '../server/network.js'
import { tableArrival } from '../public/plan.js'

test('A late seat is protected through grace, times out once per card, and can hand off a signed seat safely', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 12) })
  const db = emptyHouse()
  const h = house(db, new Map())
  function login(token) {
    const client = {
      emit(k, v) {
        if (k === 'state') this.state = structuredClone(v)
        if (k === 'welcome') this.token = v.token
        if (k === 'seasonBook') this.book = v
      },
      send(verb, fields) {
        const { key, day, phase, seq } = this.state.season || {}
        h.receive(this, { verb, owner: this.user, key, day, phase, seq, ...fields })
      },
    }
    h.connect(client, { token })
    return client
  }
  const people = Array.from({ length: 12 }, () => login())
  const host = people[0]
  Object.assign(db.users[host.user], tableArrival('crown'))
  host.send('create', { game: 'crown', mode: 'private', config: { format: 'twelve' } })
  const { key } = host.state.lobby
  for (const s of people.slice(1)) s.send('join', { code: key })
  host.send('launch', { key })
  const old = people.pop()
  h.disconnect(old)
  for (const s of people) s.send('ready')
  function tick(n) {
    t.mock.timers.tick(n)
    h.tick()
  }
  tick(11999)
  assert.deepEqual(host.state.season.waiting, [old.user])
  const back = login(old.token)
  old.send('end')
  assert.equal(back.state.season.key, key)
  h.disconnect(back)
  tick(11999)
  assert.equal(host.state.season.running, false)
  tick(1)
  assert.equal(host.state.season.running, true)
  for (let round = 0; round < 7; round++) {
    // Other tables play on and finish before the absent seat's first clock.
    for (let i = 0; people.some((s) => s.state.match.actions.length); i++) {
      assert.ok(i < 7)
      for (const s of people) {
        const { key, seat, rev, actions } = s.state.match
        if (actions.length) s.send('act', { key, seat, rev, id: actions[0].id })
      }
    }
    tick(90000)
  }
  assert.equal(host.state.season.day, 2)
  const late = login(back.token)
  assert.equal(late.state.match, null)
  const record = h.completed.find((row) => row.owners.includes(late.user))
  const seat = record.owners.indexOf(late.user)
  const moves = record.body.events.filter((row) => row.seat === seat)
  assert.equal(moves.length, 7)
  assert.ok(moves.every((move) => move.source === 'timeout'))
  assert.equal(late.state.me.ledger.crown.finished, 0)
  for (const s of people) s.send('dismiss', { key: s.state.match.key })
  const { members, sheet } = late.state.season
  const mine = members.find((a) => a.id === late.user)
  const partner = members[sheet.desk.eligible[0] - 1]
  const other = people.find((s) => s.user === partner.id)
  late.send('accord', { op: 'cover', target: partner.seed })
  const [offer] = other.state.season.sheet.desk.offers
  other.send('accord', { op: 'accept', offer: offer.id })
  late.send('end')
  assert.equal(late.state.season, null)
  const sub = other.state.season.members[mine.seed - 1]
  assert.equal(sub.resident, true)
  assert.notEqual(sub.id, mine.id)
  assert.equal(other.state.season.sheet.desk.signed, mine.seed)
  for (const s of people) s.send('ready')
  assert.equal(other.state.season.running, true)
  tick(90000)
  assert.equal(other.state.season.day, 3)
  late.send('seasonBook')
  assert.equal(late.book, undefined)
  assert.ok(!late.state.me.ledger.stairs)
  assert.equal(db.users[late.user].match, null)
})
