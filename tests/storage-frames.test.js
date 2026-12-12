import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { commitQueue } from '../server/store.js'
import { onStream, wire } from '../public/stream.js'
import { createDelivery } from '../server/stream.js'

// Capture the bytes and ordering of a real protocol exchange with mutable
// player views, using the shipping codec on both sides of the boundary.
const json = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
function observer(version) {
  const bus = new EventEmitter()
  const messages = [],
    views = []
  onStream(bus, (name, value) => views.push([name, json(value)]))
  return {
    messages,
    views,
    handshake: { auth: { wire: version } },
    emit(name, value) {
      const copy = json(value)
      messages.push([name, copy])
      bus.emit(name, copy)
    },
    disconnect(force) {
      messages.push(['disconnected', force])
    },
  }
}
function shelf(fail = false, preview = false) {
  let count = 0
  const store = preview
    ? null
    : {
        commit() {
          if (fail) throw Error('Storage failure fixture')
          count++
        },
      }
  const writer = commitQueue(
    store,
    {},
    {
      changed: () => true,
      clean() {},
      completed: [],
      lookups: [],
    },
  )
  return { ...writer, commits: () => count }
}
function frame(id) {
  return {
    now: 1,
    invitations: [],
    me: { id, ledger: {}, pieces: 3 },
    match: {
      key: 'one',
      rev: 0,
      seat: 0,
      score: [0, 0],
      play: true,
      actions: [{ id: '7', label: '7♠' }],
      sealed: null,
    },
    lobby: null,
    season: {
      key: 'season',
      seq: 1,
      day: 1,
      phase: 'main',
      running: true,
      members: [
        { seed: 1, name: 'Self', pieces: 0 },
        { seed: 2, name: 'Other', pieces: 0 },
      ],
      sheet: { pairs: [[1, 2]], desk: null },
      tables: [
        {
          game: 'crown',
          score: [0, 0],
          round: 1,
          names: ['Self', 'Other'],
          over: false,
          deadline: 100,
        },
      ],
      ready: [],
    },
    available: [],
  }
}

for (const version of [wire, 0]) {
  test('Storage preserves every frame and ordering boundary for wire ' + version, () => {
    const q = shelf()
    const deliver = createDelivery()
    const [a, b] = [observer(version), observer(version)]
    const counterparts = new Map([
      [a, observer(version)],
      [b, observer(version)],
    ])
    function event(peer, name, body) {
      const copy = counterparts.get(peer)
      if (name === 'replaced') copy.disconnect(true)
      else deliver(copy, name, body)
      q.emit(peer, name, body)
      q.stage()
    }
    const aa = frame('a'),
      bb = frame('b')
    event(a, 'welcome', { token: 'only a' })
    event(b, 'welcome', { token: 'only b' })
    event(a, 'state', aa)
    event(b, 'state', bb)
    aa.now++
    aa.match.sealed = aa.match.actions[0].id
    aa.match.play = false
    aa.match.actions.length = 0
    event(a, 'state', aa)
    event(a, 'notice', 'Choice accepted')
    event(b, 'state', bb)
    aa.now++
    aa.match.rev++
    aa.match.score[0] = 3
    aa.match.over = true
    aa.match.summary = 'Won'
    aa.me.ledger.crown = { moves: 1 }
    aa.season.tables[0].score[0] = 3
    aa.season.tables[0].over = true
    event(a, 'state', aa)
    const record = { key: 'one', rows: [{ events: [{ id: '7' }] }] }
    event(a, 'records', record)
    record.rows[0].events[0].id = 'changed'
    aa.now++
    aa.match = null
    aa.season.seq++
    aa.season.running = false
    aa.season.members[0].pieces = 6
    aa.season.sheet.desk = { signed: null, offers: [{ from: 1, to: 2, id: 22 }], notes: [] }
    event(a, 'state', aa)
    aa.now++
    aa.season.sheet.desk.offers.pop()
    aa.season.sheet.desk.notes.push('Accepted')
    aa.season.sheet.desk.signed = 2
    aa.season.ready.push('a')
    event(a, 'state', aa)
    aa.season.ready.push('b')
    event(b, 'replaced')
    assert.equal(q.commits(), 0)
    for (const peer of [a, b]) assert.equal(peer.messages.length, 0)
    q.flush()
    assert.equal(q.commits(), 1)
    for (const [peer, copy] of counterparts) {
      assert.deepEqual(peer.messages, copy.messages)
      assert.deepEqual(peer.views, copy.views)
    }
    assert.ok(!JSON.stringify(b.messages).includes('only a'))
    assert.equal(b.views.at(-1)[1].match.sealed, null)
    assert.equal(a.views[1][1].match.sealed, '7')
    assert.equal(a.views[1][1].match.rev, 0)
    assert.deepEqual(a.views[3][1].season.sheet.desk.offers, [{ from: 1, to: 2, id: 22 }])
    assert.deepEqual(a.views.at(-1)[1].season.ready, ['a'])
  })
}

test('A failed write releases no staged welcome, turn, review or takeover', () => {
  const q = shelf(true)
  const a = observer(wire)
  q.emit(a, 'welcome', { token: 'private' })
  q.emit(a, 'state', frame('a'))
  q.emit(a, 'records', { rows: [] })
  q.emit(a, 'replaced')
  q.stage()
  assert.throws(q.flush, /Storage failure fixture/)
  assert.throws(() => q.emit(a, 'state', frame('a')), /Storage failure fixture/)
  assert.deepEqual(a.messages, [])
})

test('Database-free previews retain the signed receipt, acknowledgement and full reset order', () => {
  const q = shelf(false, true)
  const a = observer(wire)
  const view = frame('a')
  view.receipt = 'first'
  q.emit(a, 'state', view)
  q.stage()
  assert.equal(a.views[0][1].receipt, 'first')
  q.emit(a, 'reviewSaved', { owner: 'a', review: { id: 'one' } })
  view.receipt = 'next'
  q.emit(a, 'state', view)
  q.stage()
  assert.equal(a.views[1][1].receipt, 'next')
  delete view.receipt
  q.emit(a, 'state', view)
  q.stage()
  assert.equal(a.views[2][1].receipt, undefined)
  assert.deepEqual(
    a.messages.map(([n]) => n),
    ['state', 'reviewSaved', 'update', 'state'],
  )
})
