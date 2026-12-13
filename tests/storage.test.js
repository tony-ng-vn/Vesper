// Run with the other PostgreSQL integration tests on an empty test cluster.
// Exercise the public WebSocket contract without reading any saved profiles.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { servers, until } from './continuity-fixture.js'
import { wire } from '../public/stream.js'

const options = { skip: !process.env.TEST_DATABASE_URL, timeout: 60000 }

test(
  'Switching between local and remote owners keeps an unchanged private hand off the wire',
  options,
  async (t) => {
    const start = servers(t, 'pg')
    const left = await start(),
      right = await start()
    const host = await left.open(),
      guest = await right.open({ wire })
    const updates = []
    guest.on('update', (change) => updates.push(change))
    host.sendAction('move', { x: 0, z: 4, yaw: 0 })
    host.sendAction('create', { game: 'crown', mode: 'private' })
    await until(() => host.s.lobby)
    guest.sendAction('join', { code: host.s.lobby.key })
    await until(() => host.s.match && updates.some((v) => v.match?.key === host.s.match.key))
    const before = JSON.stringify(host.s.match)
    // The host's last hand came from right. This update is local to left.
    host.sendAction('training', { enabled: true })
    await until(() => host.s.me.training)
    assert.equal(JSON.stringify(host.s.match), before)
    // The guest's last hand came from right. This update crosses the
    // outbox from left and changes pieces but not the cards or deadline.
    host.sendAction('gift', { to: guest.s.me.id })
    const transfer = () => updates.find((v) => (v.me || v.profile)?.pieces === 4)
    await until(() => transfer() && host.s.me.pieces === 2)
    assert.equal(transfer().match, undefined)
    assert.equal(transfer().deal, undefined)
    assert.equal(host.s.me.pieces, 2)
  },
)

// Optional real-clock rehearsal with both workers alive but no further
// commands. The transport renewal must preserve the original cutoff.
if (process.env.VESPER_QUIET_CLOCK === '1' && process.env.TEST_DATABASE_URL)
  test(
    'a quiet human table wakes at its original deadline after renewal',
    { timeout: 140000 },
    async (t) => {
      const start = servers(t, 'pg')
      const host = await start(),
        guest = await start()
      const a = await host.open(),
        b = await guest.open()
      a.sendAction('move', { x: 0, z: 4, yaw: 0 })
      a.sendAction('create', { game: 'crown', mode: 'private' })
      await until(() => a.s.lobby)
      b.sendAction('join', { code: a.s.lobby.key })
      await until(() => a.s.match && b.s.match)
      const { key, deadline } = a.s.match
      assert.ok(deadline > Date.now() + 80000)
      a.act('7')
      await until(() => a.s.match.sealed === '7')
      await delay(deadline - Date.now() - 7500)
      b.close()
      const renewed = await guest.open({ token: b.token })
      assert.equal(renewed.s.match.key, key)
      assert.equal(renewed.s.match.deadline, deadline)
      assert.equal(renewed.s.match.sealed, null)
      assert.equal(renewed.s.match.over, false)
      await until(() => a.s.match.over && renewed.s.match.over)
      const elapsed = Date.now() - deadline
      t.diagnostic('Both seats received timeout ' + elapsed + ' ms after the deadline')
      assert.ok(elapsed >= 0 && elapsed < 3000)
      for (const c of [a, renewed]) {
        assert.equal(c.s.match.winner, 0)
        assert.ok(c.s.now >= deadline)
      }
      assert.equal(a.s.me.ledger.crown.wins, 1)
      assert.equal(renewed.s.me.ledger.crown.losses, 1)
    },
  )

test(
  'quiet workers wake for addressed changes and deliver the public roster to the original sockets',
  options,
  async (t) => {
    const start = servers(t, 'pg')
    const left = await start(),
      right = await start()
    const a = await left.open(),
      b = await right.open(),
      c = await right.open()
    for (const user of [a, b, c]) {
      user.on('people', (list) => {
        user.people = list
      })
      user.on('roster', () => assert.fail('Internal outbox message was exposed'))
    }
    // Quoted strings, a literal backslash and Unicode line separators
    // must stay inside their own message when the recipients interleave.
    const first = 'A "table", 🜁 \\n / Tuesday'
    const second = 'Private response 1\u20282\u20293'
    a.sendAction('chat', { to: b.s.me.id, text: first })
    a.sendAction('chat', { to: c.s.me.id, text: second })
    a.sendAction('chat', { to: b.s.me.id, text: 'Closing note' })
    await until(() => b.chats.length >= 2 && c.chats.length >= 1)
    assert.deepEqual(
      b.chats.map((m) => m.text),
      [first, 'Closing note'],
    )
    assert.deepEqual(
      c.chats.map((m) => m.text),
      [second],
    )
    await delay(350)
    a.sendAction('move', { x: 0, z: 4, yaw: 0.22 })
    const avatar = (user) => user.people?.find((v) => v.id === a.s.me.id)
    await until(() => [a, b, c].every((p) => avatar(p)?.yaw === 0.22))
    await delay(350)
    a.sendAction('gesture', { id: 'wave' })
    await until(() => [a, b, c].every((p) => avatar(p)?.motion?.id === 'wave'))
    const replacement = await left.open({ token: b.token })
    await until(() => !b.connected)
    assert.equal(replacement.s.me.id, b.s.me.id)
    // A replaced connection cannot collect a new profile update.
    c.sendAction('gift', { to: replacement.s.me.id })
    await until(() => replacement.s.me.pieces === 4 && c.s.me.pieces === 2)
    assert.equal(b.s.me.pieces, 3)
    await until(() => avatar(c)?.motion === null)
    assert.equal(avatar(c).z, 4)
  },
)

test(
  'mixed page, private detail and foreign review requests preserve each owner and response order',
  options,
  async (t) => {
    const start = servers(t, 'pg')
    const host = await start()
    const guests = await Promise.all([host.open(), host.open(), host.open()])
    const keys = []
    for (let game = 0; game < 2; game++) {
      for (const g of guests) {
        g.sendAction('move', { x: 0, z: 4, yaw: 0 })
        g.sendAction('create', { game: 'crown', mode: 'practice' })
      }
      await until(() => guests.every((c) => c.s.match?.play))
      keys.push(guests.map((c) => c.s.match.key))
      guests.forEach((c, i) => c.act(String(i + 1)))
      await until(() => guests.every((c) => c.s.match.rev === 1))
      guests.forEach((c) => c.sendAction('resign', { key: c.s.match.key }))
      await until(() => guests.every((c) => c.s.match.over))
      guests.forEach((c) => c.sendAction('dismiss', { key: c.s.match.key }))
      await until(() => guests.every((c) => !c.s.match))
    }
    guests.forEach((c, i) => {
      c.answers = []
      c.on('records', (r) => c.answers.push(r))
      for (const q of [
        { key: keys[0][i] },
        { offset: 0 },
        { key: keys[1][(i + 1) % 3] },
        { offset: 1 },
        { key: keys[1][i] },
      ])
        c.sendAction('records', q)
    })
    await until(() => guests.every((c) => c.answers.length === 5))
    guests.forEach((c, i) => {
      const [old, page, foreign, tail, latest] = c.answers
      assert.deepEqual(
        page.rows.map((r) => r.id),
        [keys[1][i], keys[0][i]],
      )
      assert.equal(page.rows[0].events, undefined)
      assert.deepEqual(
        tail.rows.map((r) => r.id),
        [keys[0][i]],
      )
      assert.deepEqual(foreign.rows, [])
      for (const [game, r] of [
        [0, old],
        [1, latest],
      ]) {
        assert.equal(r.rows[0].id, keys[game][i])
        assert.equal(r.rows[0].events[0].id, String(i + 1))
        assert.ok(r.rows[0].events.every((e) => e.seat === 0))
      }
    })
  },
)
