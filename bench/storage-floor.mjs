import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { delay, root, output } from './local.mjs'
import { withHouse } from './storage-local.mjs'
const { onStream, wire } = await import(join(root, 'public/stream.js'))
const total = +process.env.GUESTS || 12
assert.ok(total > 0 && total % 2 === 0 && total <= 100)
const steps = +process.env.STEPS || 24,
  latencies = [],
  spans = [],
  info = {}
const summary = (values) => {
  const list = values.slice().sort((a, b) => a - b)
  const pick = (p) => Math.round(list[Math.ceil(p * list.length) - 1] * 100) / 100
  return { n: list.length, p50: pick(0.5), p95: pick(0.95), max: pick(1) }
}
await withHouse(async (conn) => {
  const guests = [],
    errors = []
  let target, mark, pending
  const until = async (fn, stage) => {
    const deadline = Date.now() + 25000
    while (!fn()) {
      assert.deepStrictEqual(errors, [])
      assert.ok(Date.now() < deadline, 'Waiting for ' + stage)
      await delay(4)
    }
  }
  const enter = () => {
    const socket = io(conn.url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: { wire },
    })
    const g = { socket }
    guests.push(g)
    onStream(socket, (label, data) => {
      if (label === 'state') g.state = data
      if (label !== 'people') return
      g.people = data
      if (!pending?.has(g)) return
      if (data.length !== total || data.some((p) => !target.has(p.id) || p.yaw !== target.get(p.id)))
        return
      pending.delete(g)
      const elapsed = performance.now() - mark
      latencies.push(elapsed)
      if (!pending.size) spans.push(elapsed)
    })
    for (const k of ['notice', 'disconnect', 'connect_error'])
      socket.on(k, (v) => errors.push(k + ' ' + v))
  }
  try {
    for (let i = 0; i < total; i++) enter()
    await until(() => guests.every((g) => g.state && g.people?.length === total), 'all guests')
    await conn.quiet()
    conn.mark('admission')
    target = new Map()
    info.start = Date.now()
    info.moves = 0
    for (let i = 0; i < steps; i++) {
      await delay([8, 28, 48, 17, 11, 37][i % 6])
      const active =
        i % 3 === 0
          ? guests
          : i % 3 === 1
            ? [guests[i % total]]
            : guests.filter((g, j) => j % 2 === i % 2)
      pending = new Set(guests)
      const yaw = (i + 1) / 8
      for (const g of active) target.set(g.state.me.id, yaw)
      mark = performance.now()
      for (const [j, g] of active.entries()) {
        g.socket.emit('do', {
          verb: 'move',
          owner: g.state.me.id,
          x: j / total,
          z: 4 + (i % 10) * 0.1,
          yaw,
        })
        info.moves++
      }
      await until(() => !pending.size, 'roster wave ' + i)
    }
    info.end = Date.now()
    conn.mark('walk')
    info.socket = conn.phases.walk.total
    await conn.quiet()
    for (const g of guests) {
      assert.equal(g.people.length, total)
      assert.deepEqual(new Set(g.people.map((p) => p.id)), new Set(target.keys()))
      for (const p of g.people) {
        assert.equal(target.get(p.id), p.yaw)
        assert.ok(!('token' in p) && !('lastBook' in p) && !('bookRef' in p))
      }
    }
    assert.deepStrictEqual(errors, [])
    assert.equal(latencies.length, total * steps)
    assert.equal(spans.length, steps)
  } finally {
    for (const g of guests) g.socket.close()
  }
})
const workers = [0, 1].map((i) => JSON.parse(readFileSync(join(output, 'probe-' + i + '.json'))))
const cpu = workers.reduce((n, w) => {
  const last = (t) => w.entries.filter((x) => x[1] < t).at(-1)?.[5] || 0
  return n + last(info.end + 1) - last(info.start)
}, 0)
const events = workers.flatMap((s) => s.entries).filter(([k, t]) => t >= info.start && t <= info.end)
console.log(
  JSON.stringify({
    name: process.env.STORAGE_VISIT,
    total,
    steps,
    moves: info.moves,
    latencies: summary(latencies),
    spans: summary(spans),
    ms: info.end - info.start,
    socketBytes: info.socket,
    cpu: Math.round(cpu),
    bytes: events.reduce((n, v) => n + v[2] + v[3], 0),
    writes: events.filter((v) => v[0] === 'exchange').length,
    workers: workers.reduce((n, v) => n + v.cpu, 0),
    pg: workers.some((v) => v.backendMs == null) ? null : workers.reduce((n, v) => n + v.backendMs, 0),
  }),
)
