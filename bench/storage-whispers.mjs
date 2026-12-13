import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { delay, root, output } from './local.mjs'
import { withHouse } from './storage-local.mjs'
const { onStream, wire } = await import(join(root, 'public/stream.js'))
const total = Number(process.env.ATTEMPTS || 48)
assert.ok(total > 0 && total % 4 === 0 && total <= 400)
const times = { whisper: [], transfer: [] }
const info = {}
const summary = (list) => {
  const v = list.slice().sort((a, b) => a - b)
  const p = (x) => Math.round(v[Math.ceil(x * v.length) - 1] * 100) / 100
  return { n: v.length, p50: p(0.5), p95: p(0.95), max: p(1) }
}
await withHouse(async (conn) => {
  const errors = [],
    guests = []
  let pending
  function finish(g, label, value) {
    if (pending?.receiver !== g || pending?.label !== label) return
    if (value !== pending.goal) return
    const elapsed = performance.now() - pending.sent
    times[label].push(elapsed)
    pending.resolve()
    pending = null
  }
  function joinGuest() {
    const socket = io(conn.url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: { wire },
    })
    const guest = { socket, private: 0, notice: 0 }
    guests.push(guest)
    onStream(socket, (label, data) => {
      if (label === 'state') {
        guest.state = data
        finish(guest, 'transfer', data.me.pieces)
      }
      if (label === 'people') guest.online = data.length
    })
    socket.on('chat', (m) => {
      if (m.channel === 'Whisper') {
        guest.private++
        finish(guest, 'whisper', m.text)
      }
    })
    socket.on('notice', (text) => {
      if (/^Piece given to Guest [0-9]+$/.test(text) || /^Guest [0-9]+ sent you a piece[.]$/.test(text))
        guest.notice++
      else errors.push('unexpected notice ' + text)
    })
    for (const label of ['connect_error', 'disconnect'])
      socket.on(label, (v) => errors.push(label + ':' + v))
  }
  try {
    for (let i = 0; i < 4; i++) joinGuest()
    const deadline = Date.now() + 24000
    while (!guests.every((g) => g.state && g.online === 4)) {
      assert.deepEqual(errors, [])
      assert.ok(Date.now() < deadline)
      await delay(20)
    }
    await conn.quiet()
    const gaps = [12, 66, 128, 41, 9, 115, 59, 94, 151, 26, 87]
    const samples = total * 2
    info.start = Date.now()
    for (let i = 0; i < samples; i++) {
      await delay(gaps[i % gaps.length])
      const a = guests[(i >> 1) % 2],
        b = guests[1 - ((i >> 1) % 2)]
      const changed = i % 2 === 1
      const label = changed ? 'transfer' : 'whisper'
      const goal = changed ? b.state.me.pieces + 1 : 'A private seat · ' + i
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Timed out on ' + label)), 14000)
        pending = {
          label,
          goal,
          receiver: b,
          sent: performance.now(),
          resolve() {
            clearTimeout(timer)
            resolve()
          },
        }
        a.socket.emit('do', {
          owner: a.state.me.id,
          to: b.state.me.id,
          ...(changed ? { verb: 'gift' } : { verb: 'chat', text: goal }),
        })
      })
      assert.deepEqual(errors, [])
    }
    info.end = Date.now()
    await conn.quiet()
    assert.deepEqual(
      guests.map((g) => g.notice),
      [total, total, 0, 0],
    )
    assert.deepEqual(
      guests.map((g) => g.private),
      [total / 2, total / 2, 0, 0],
    )
    assert.deepEqual(
      guests.map((g) => g.state.me.pieces),
      [3, 3, 3, 3],
    )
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
    whispers: summary(times.whisper),
    transfers: summary(times.transfer),
    ms: info.end - info.start,
    cpu: Math.round(cpu),
    bytes: events.reduce((n, v) => n + v[2] + v[3], 0),
    commands: events.filter((v) => v[0] !== 'transaction').length,
    workers: workers.reduce((n, v) => n + v.cpu, 0),
    pg: workers.some((v) => v.backendMs == null) ? null : workers.reduce((n, v) => n + v.backendMs, 0),
  }),
)
