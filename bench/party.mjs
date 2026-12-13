// One house, one real socket per guest, n/2 private games. No external target.
import { io } from 'socket.io-client'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { root, repeat, delay, save, withHouse } from './local.mjs'
const sizes = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [2, 8]
const game = process.env.PARTY_GAME || 'crown'
assert.ok(game === 'crown' || game === 'memory', 'choose crown or memory')
const memory = game === 'memory'
const arrival = memory ? (await import(resolve(root, 'public/plan.js'))).tableArrival(game) : null
// Shared, disjoint and identical picks. Keep the same two hands across builds.
const plays = memory
  ? [
      ['1', '13', '24', '35', '5'],
      ['3', '24', '25', '35', '45'],
    ]
  : [
      ['7', '6', '5', '4', '3', '2', '1'],
      ['1', '2', '3', '4', '5', '6', '7'],
    ]
const steps = Number(process.env.WALK_STEPS || 24)
const interval = Number(process.env.WALK_MS || 100)
assert.ok(Number.isInteger(steps) && steps > 0 && Number.isFinite(interval) && interval >= 0)
const file = resolve(root, 'public/stream.js')
const protocol = !process.env.LEGACY && existsSync(file) ? await import(file) : null
const round = (n) => Math.round(n * 100) / 100
const now = () => performance.now()
function stats(arr) {
  if (!arr.length) return null
  const sorted = arr.slice().sort((a, b) => a - b)
  const q = (p) => round(sorted[Math.ceil(arr.length * p) - 1])
  return { count: arr.length, p50: q(0.5), p95: q(0.95), max: q(1) }
}
async function play(conn, n, id) {
  const guests = [],
    alarms = [],
    timings = {},
    counts = {},
    lag = [],
    replies = [],
    flips = [],
    moves = new Map(),
    players = new Map()
  let phase = now()
  const mark = (name) => {
    timings[name] = round(now() - phase)
    phase = now()
    conn.mark(name)
  }
  function guest(i, token) {
    const started = now(),
      listeners = new Set()
    const socket = io(conn.url, {
      transports: ['websocket'],
      auth: { token, wire: protocol?.wire },
      forceNew: true,
      reconnection: false,
      timeout: 45000,
    })
    const g = { i, socket, people: [], chats: [], notices: [], records: null, joinMs: null }
    function update(label, data) {
      if (label === 'state') {
        g.state = data
        g.joinMs ??= now() - started
        players.set(data.me.id, g)
      }
      if (label === 'people') {
        g.people = data
        const other = guests[(i + 1) % n]?.state?.me.id
        const marker = moves.get(other)
        if (marker && data.find((p) => p.id === other)?.yaw === marker.yaw) {
          lag.push(now() - marker.at)
          moves.delete(other)
        }
      }
      for (const fn of listeners) fn()
    }
    if (protocol) protocol.onStream(socket, update)
    else for (const label of ['state', 'people']) socket.on(label, (v) => update(label, v))
    socket.on('welcome', (v) => (g.token = v.token))
    socket.on('notice', (v) => g.notices.push(v))
    socket.on('chat', (v) => g.chats.push(v))
    socket.on('records', (v) => {
      g.records = v
      update('records', v)
    })
    socket.on('connect_error', (e) => alarms.push(e.message))
    socket.on('disconnect', (reason) => {
      if (!g.closed) alarms.push(reason)
    })
    socket.onAny((label) => (counts[label] = (counts[label] || 0) + 1))
    g.send = (verb, body = {}) => socket.emit('do', { owner: g.state.me.id, verb, ...body })
    g.until = (check, desc) =>
      new Promise((ok, fail) => {
        const timer = setTimeout(() => {
          listeners.delete(fn)
          fail(
            Error(
              'Guest ' +
                i +
                ' timed out waiting for ' +
                desc +
                ' ' +
                JSON.stringify([g.notices.slice(-2), alarms.slice(-2)]),
            ),
          )
        }, 60000)
        function fn() {
          if (!check(g)) return
          listeners.delete(fn)
          clearTimeout(timer)
          ok()
        }
        listeners.add(fn)
        fn()
      })
    g.act = async (rank, check) => {
      const { key, rev, actions } = g.state.match
      assert.ok(actions.some((a) => a.id === rank))
      const t = now()
      g.send('act', { id: rank, key, rev, seat: i % 2 })
      await g.until(check, 'action ' + rank)
      const samples = rank === 'turn' ? flips : replies
      samples.push(now() - t)
    }
    g.close = () => {
      g.closed = true
      socket.close()
    }
    return g
  }
  try {
    for (let i = 0; i < n; i++) guests.push(guest(i))
    await Promise.all(
      guests.map((g) => g.until((p) => p.token && p.state && p.people.length === n, 'roster')),
    )
    await conn.quiet()
    mark('enter')
    const joins = stats(guests.map((g) => g.joinMs))
    const position = (i, step) => ({
      x: (arrival?.x || 0) + 0.54 * Math.sin((i + step) * 0.17),
      z: arrival
        ? arrival.z + 3 * (1 - (step + 1) / steps)
        : Math.max(4.2, 7.32 - (3.12 * (step + 1)) / steps),
      yaw: 0.166 * Math.cos((i + step) * 0.37) + step * 0.002,
    })
    const walk = now()
    for (let step = 0; step < steps; step++) {
      const next = walk + interval * step
      if (now() < next) await delay(next - now())
      for (const g of guests) {
        const p = position(g.i, step)
        moves.set(g.state.me.id, { yaw: p.yaw, at: now() })
        g.send('move', p)
      }
    }
    await Promise.all(
      guests.map((g) =>
        g.until(
          (p) =>
            p.people.length === n &&
            p.people.every((q) => {
              const expected = position(players.get(q.id).i, steps - 1)
              return expected.yaw === q.yaw && expected.x === q.x && expected.z === q.z
            }),
          'final walk frame',
        ),
      ),
    )
    const walkMs = round(now() - walk)
    await conn.quiet()
    mark('walk')
    const hosts = guests.filter((g) => g.i % 2 === 0)
    const visitors = guests.filter((g) => g.i % 2 === 1)
    for (const host of hosts) host.send('create', { game, mode: 'private' })
    await Promise.all(hosts.map((p) => p.until((g) => g.state.lobby, 'table')))
    for (const host of hosts) {
      const to = guests[host.i + 1].state.me.id
      host.send('invite', { to, key: host.state.lobby.key })
      host.send('chat', { to, text: 'Tea for ' + host.i })
    }
    await Promise.all(visitors.map((p) => p.until((g) => g.state.invitations.length === 1, 'invite')))
    for (const g of visitors) {
      const code = guests[g.i - 1].state.lobby.key
      assert.equal(g.state.invitations[0].key, code)
      assert.equal(g.state.available.length, 0)
      g.send('join', { invited: true, code })
    }
    await Promise.all(guests.map((p) => p.until((g) => g.state.match?.round === 1, 'deal')))
    for (const g of visitors) {
      assert.deepEqual(
        g.chats.map((m) => m.text),
        ['Tea for ' + (g.i - 1)],
      )
      assert.equal(g.state.match.key, guests[g.i - 1].state.match.key)
    }
    assert.equal(new Set(hosts.map((g) => g.state.match.key)).size, n / 2)
    await conn.quiet()
    mark('invite')
    // Previous editions turned locally. Exercise both through the advertised menu.
    const gated = memory && hosts[0].state.match.actions[0].id === 'turn'
    async function turnOver(seats) {
      await Promise.all(
        seats.map(async (g) => {
          const { memorize, strip, rev, deadline } = g.state.match
          assert.equal(memorize.length, 6)
          assert.equal(strip, null)
          await g.act('turn', (p) => p.state.match.actions.length === 15)
          const deal = g.state.match
          assert.equal(deal.rev, rev)
          assert.equal(deal.deadline, deadline)
          assert.equal(deal.memorize, null)
          assert.equal(deal.strip.length, 3)
        }),
      )
    }
    for (let turn = 1; turn <= plays[0].length; turn++) {
      const before = visitors.map((g) => JSON.stringify(g.state.match))
      if (gated) await turnOver(hosts)
      await Promise.all(hosts.map((g) => g.act(plays[0][turn - 1], (p) => !p.state.match.play)))
      assert.deepEqual(
        visitors.map((g) => JSON.stringify(g.state.match)),
        before,
        'sealed bid leaked',
      )
      if (turn === 1) {
        // Replace a guest mid-turn with its saved token, in a fresh transport session.
        const old = guests[0],
          fresh = guest(0, old.token)
        old.close()
        guests[0] = hosts[0] = fresh
        await fresh.until((g) => g.state?.match && g.people.length === n, 'rejoin')
        assert.equal(fresh.state.me.id, old.state.me.id)
        assert.equal(fresh.state.match.play, false)
        assert.equal(fresh.state.match.key, old.state.match.key)
        assert.equal(fresh.state.match.round, turn)
      }
      const resolved = (p) => p.state.match.over || p.state.match.round > turn
      if (gated) await turnOver(visitors)
      await Promise.all(visitors.map((g) => g.act(plays[1][turn - 1], resolved)))
      await Promise.all(hosts.map((g) => g.until(resolved, 'reveal')))
      for (const g of visitors) assert.deepEqual(g.state.match.score, guests[g.i - 1].state.match.score)
    }
    for (const g of guests) {
      assert.equal(g.state.match.over, true)
      assert.equal(g.state.me.ledger[game].finished, 1)
      assert.equal(g.state.me.ledger[game].moves, plays[0].length)
    }
    await conn.quiet()
    mark('play')
    for (const g of guests) g.send('records', { key: g.state.match.key })
    await Promise.all(guests.map((p) => p.until((g) => g.records?.rows.length === 1, 'review')))
    for (const g of guests) {
      const { seat, events } = g.records.rows[0]
      assert.equal(seat, g.i % 2)
      assert.deepEqual(
        events.map((e) => e.id),
        plays[seat],
      )
    }
    if (n > 2) {
      guests[0].records = null
      guests[0].send('records', { key: guests[2].state.match.key })
      await guests[0].until((g) => g.records, 'cross-table review denied')
      assert.deepEqual(guests[0].records.rows, [])
    }
    await conn.quiet()
    mark('review')
    assert.deepEqual(alarms, [])
    return {
      n,
      id,
      steps,
      interval,
      joins,
      walkMs,
      seenByNext: stats(lag),
      responses: stats(replies),
      ...(memory ? { game, privateTurns: stats(flips) } : {}),
      wire: protocol?.wire || 1,
      counts,
      timings,
      phases: conn.phases,
      total: conn.snapshot(),
      alarms,
    }
  } finally {
    for (const p of guests) p.close()
  }
}

for (const n of sizes) {
  assert.ok(
    Number.isInteger(n) && n >= 2 && n % 2 === 0 && n <= 200,
    'supply an even guest count from 2 to 200',
  )
  for (let id = 0; id < repeat; id++) {
    const report = await withHouse((c) => play(c, n, id))
    await save((memory ? 'party-memory-' : 'party-') + n + '-' + id, report)
    console.log(
      n,
      id,
      report.total.total,
      'bytes',
      report.walkMs,
      'ms walking',
      report.responses,
      'ms per play',
    )
  }
}
