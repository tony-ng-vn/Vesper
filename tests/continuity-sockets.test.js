import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { servers, until } from './continuity-fixture.js'

for (const mode of ['sqlite', 'pg']) {
  test(
    mode + ' private rematch survives replacement and crash with correct seats, decisions and ledger',
    { skip: mode === 'pg' && !process.env.TEST_DATABASE_URL, timeout: 90000 },
    async (t) => {
      const start = servers(t, mode)
      const host = await start(),
        guest = mode === 'pg' ? await start() : host
      // Cold workers must also be able to initialize and seat guests together.
      let [a, b] = await Promise.all([host.open(), guest.open()])
      const observer = await guest.open()
      a.sendAction('training', { enabled: true })
      for (let j = 0; j < 30; j++) a.sendAction('move', { x: 0, z: 7 - j / 10, yaw: 0 })
      a.sendAction('create', { game: 'crown', mode: 'private' })
      await until(() => a.s.lobby)
      const code = a.s.lobby.key
      a.sendAction('chat', { scope: code, text: 'Private table' })
      a.sendAction('invite', { key: code, to: b.s.me.id })
      await until(() => b.s.invitations.length && a.s.lobby.sent.length)
      assert.ok(a.chats.some((c) => c.text === 'Private table'))
      assert.ok(!observer.chats.length)
      b.sendAction('join', { code, invited: true })
      await until(() => a.s.match && b.s.match)
      const key = a.s.match.key
      a.act('7')
      a.act('6')
      await until(() => a.s.match.sealed === '7')
      const old = a
      a = await host.open({ token: old.token })
      await until(() => !old.connected)
      assert.equal(a.s.match.key, key)
      assert.equal(a.s.match.sealed, '7')
      assert.equal(b.s.match.sealed, null)
      assert.equal(b.s.match.play, true)
      for (let rank = 7; rank >= 1; rank--) {
        if (rank < 7) a.act(String(rank))
        b.act(String(rank))
        await until(() => [a, b].every((c) => c.s.match.rev === 8 - rank))
      }
      assert.equal(a.s.match.winner, -1)
      assert.equal(a.s.me.ledger.crown.draws, 1)
      assert.equal(a.s.me.ledger.crown.moves, 7)
      b.sendAction('rematch', { key, request: true })
      await until(() => a.s.match.rematch.offered)
      const tokenB = b.token
      await host.crash()
      const next = await start()
      a = await next.open({ token: a.token })
      if (mode === 'sqlite') b = await next.open({ token: tokenB })
      await until(() => a.s.match.rematch.online)
      assert.equal(a.s.match.rematch.offered, true)
      a.sendAction('rematch', { key, request: true })
      await until(() => [a, b].every((c) => c.s.match.key !== key))
      assert.equal(a.s.match.seat, 1)
      assert.equal(b.s.match.seat, 0)
      assert.equal(a.s.match.key, b.s.match.key)
      b.sendAction('resign', { key: a.s.match.key })
      await until(() => a.s.match.over && b.s.match.over)
      assert.equal(a.s.me.ledger.crown.wins, 1)
      assert.equal(b.s.me.ledger.crown.losses, 1)
      assert.equal(b.s.me.ledger.crown.clean, 0)
      assert.equal(a.s.me.ledger.crown.finished, 1)
      a.sendAction('records', { key })
      await until(() => a.records)
      assert.equal(a.records.rows[0].seat, 0)
      assert.deepEqual(
        a.records.rows[0].events.map((e) => e.id),
        ['7', '6', '5', '4', '3', '2', '1'],
      )
      const outsider = await next.open({ token: observer.token })
      outsider.sendAction('records', { key })
      await until(() => outsider.records)
      assert.deepEqual(outsider.records.rows, [])
      assert.deepEqual(outsider.s.me.ledger, {})
      assert.equal(outsider.chats.length, 0)
      const samples = await next.samples(key)
      assert.deepEqual(
        samples.map((e) => e.action),
        ['7', '6', '5', '4', '3', '2', '1'],
      )
      assert.ok(samples.every((e) => e.seat === 0 && e.result === 'draw'))
      assert.ok(!JSON.stringify(samples).includes('Guest'))
    },
  )
}

test('preview skill, closing review and per-game counters survive a cold checkpoint handoff', async (t) => {
  const start = servers(t, 'preview')
  const first = await start()
  const a = await first.open()
  a.sendAction('move', { x: 0, z: 4, yaw: 0 })
  a.sendAction('create', { game: 'crown', mode: 'practice', skill: 'expert' })
  await until(() => a.s.match)
  a.act('7')
  await until(() => a.s.match.round === 2)
  a.sendAction('resign', { key: a.s.match.key })
  await until(() => a.saved && a.s.match.over)
  const auth = { token: a.token, receipt: a.s.receipt }
  assert.ok(auth.receipt.length < 60000)
  await first.crash()
  const again = await start()
  const b = await again.open(auth)
  assert.equal(b.s.match.skill, 'expert')
  assert.equal(b.s.me.ledger.crown.losses, 1)
  assert.equal(b.s.me.ledger.crown.wins, 0)
  assert.equal(b.s.me.ledger.crown.moves, 1)
  assert.equal(b.s.me.ledger.crown.finished, 0)
  assert.equal(b.saved.review.id, b.s.match.key)
  assert.deepEqual(
    b.saved.review.events.filter((e) => e.type === 'move').map((e) => e.id),
    ['7'],
  )
})

// Optional wall-clock rehearsal. Both processes disappear before the exact
// 90-second boundary. Neither player may gain time by resuming elsewhere.
if (process.env.VESPER_WALL_CLOCK === '1')
  test(
    'real deadline survives a transport renewal and a full process outage',
    { timeout: 150000 },
    async (t) => {
      const pg = !!process.env.TEST_DATABASE_URL
      const start = servers(t, pg ? 'pg' : 'sqlite')
      const host = await start(),
        guest = pg ? await start() : host
      const a = await host.open(),
        b = await guest.open()
      a.sendAction('move', { x: 0, z: 4, yaw: 0 })
      a.sendAction('create', { game: 'crown', mode: 'private' })
      await until(() => a.s.lobby)
      b.sendAction('join', { code: a.s.lobby.key })
      await until(() => a.s.match && b.s.match)
      const { key, deadline } = a.s.match
      assert.ok(deadline - Date.now() > 80000)
      a.act('7')
      await until(() => a.s.match.sealed === '7')
      await delay(deadline - Date.now() - 47000)
      a.close()
      const renewed = await host.open({ token: a.token })
      assert.equal(renewed.s.match.key, key)
      assert.equal(renewed.s.match.deadline, deadline)
      assert.equal(renewed.s.match.sealed, '7')
      assert.equal(b.s.match.sealed, null)
      await delay(deadline - Date.now() - 12000)
      await host.crash()
      if (pg) await guest.crash()
      await delay(deadline - Date.now() + 250)
      const next = await start()
      const returned = await next.open({ token: b.token })
      assert.equal(returned.s.match.over, true)
      assert.equal(returned.s.match.winner, 0)
      assert.equal(returned.s.me.ledger.crown.losses, 1)
      assert.equal(returned.s.match.reveal, undefined)
      returned.sendAction('records', { key })
      await until(() => returned.records)
      const [row] = returned.records.rows
      assert.equal(row.reason, 'timeout')
      assert.deepEqual(
        row.events.map((e) => e.type),
        ['timeout'],
      )
      const winner = await next.open({ token: a.token })
      assert.equal(winner.s.me.ledger.crown.wins, 1)
      assert.equal(winner.s.me.ledger.crown.clean, 0)
      assert.equal(winner.s.me.ledger.crown.moves, 1)
      winner.sendAction('records', { key })
      await until(() => winner.records)
      const [won] = winner.records.rows
      assert.equal(won.events.length, 1)
      assert.equal(won.events[0].after, undefined)
      assert.equal(won.events[0].id, '7')
    },
  )

// Requires its own disposable test database, separate from other test workers.
// Pause a house writer at the exact interleaving that formerly deadlocked
// against CREATE INDEX IF NOT EXISTS in a replacement worker.
if (process.env.VESPER_LOCK_ORDER === '1' && process.env.TEST_DATABASE_URL)
  test(
    'Postgres boot releases schema locks before waiting for a live house writer',
    { timeout: 45000 },
    async (t) => {
      const { default: pg } = await import('pg')
      const start = servers(t, 'pg')
      const old = await start()
      const a = await old.open()
      const token = a.token,
        owner = a.s.me.id
      await old.crash()
      const cold = await start()
      const writer = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL })
      await writer.connect()
      let reconnect
      try {
        await writer.query('BEGIN')
        await writer.query('UPDATE vesper_house SET body=body WHERE id=1')
        reconnect = cold.open({ token })
        const until = Date.now() + 7000
        for (;;) {
          const {
            rows: [{ waiting }],
          } = await writer.query(`
        SELECT EXISTS(SELECT 1 FROM pg_locks WHERE NOT granted
          AND pg_backend_pid() = ANY(pg_blocking_pids(pid))) AS waiting`)
          if (waiting) break
          assert.ok(Date.now() < until, 'Cold worker did not wait on the house row')
          await delay(20)
        }
        await writer.query('LOCK TABLE vesper_outbox IN ROW EXCLUSIVE MODE NOWAIT')
      } finally {
        await writer.query('ROLLBACK')
        await writer.end()
        if (reconnect) assert.equal((await reconnect).s.me.id, owner)
      }
    },
  )
