// Process and query counters only in a spawned test worker on a private Unix socket.
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const pg = createRequire(resolve('server/index.js'))('pg')
const url = new URL(process.env.DATABASE_URL)
assert.ok(process.env.STORAGE_PROBE && process.env.PORT === '0')
assert.equal(url.pathname, '/postgres')
assert.equal(url.username, 'bench')
assert.equal(url.hostname, 'localhost')
assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
assert.match(dirname(tmpdir()), /\/vesper-pg\.[a-zA-Z0-9]+$/)
const t0 = performance.now(),
  mark = process.cpuUsage(),
  pids = new Set(),
  counts = {},
  stats = []
const now = () => performance.now()
const storage = (name, ms = 0, sent = 0, bytes = 0) => {
  if (process.env.IDLE === '1') {
    const c = process.cpuUsage(mark)
    stats.push([name, Date.now(), sent, bytes, ms, (c.user + c.system) / 1000])
  }
  const x = (counts[name] ??= { calls: 0, ms: [], sent: 0, bytes: 0 })
  x.calls++
  x.ms.push(ms)
  x.sent += sent
  x.bytes += bytes
}
// The game serializes queries on each client. Attribute each transaction
// to its own session even if the worker opens a second connection.
const starts = new WeakMap()
const query = pg.Client.prototype.query
pg.Client.prototype.query = function (sql, ...args) {
  const t = now(),
    stream = this.connection.stream,
    written = stream.bytesWritten,
    read = stream.bytesRead
  const result = query.call(this, sql, ...args)
  if (typeof sql !== 'string') sql = sql?.text || ''
  if (!result?.then) return result
  return result.then((r) => {
    pids.add(this.processID)
    if (sql === 'BEGIN' || sql.startsWith('BEGIN;')) starts.set(this, t)
    if (sql === 'COMMIT' && starts.has(this)) {
      storage('transaction', now() - starts.get(this))
      starts.delete(this)
    }
    const label =
      sql === 'COMMIT'
        ? 'commit'
        : sql.includes('UPDATE vesper_house')
          ? 'exchange'
          : sql.includes('FOR UPDATE')
            ? 'lock'
            : sql.includes('vesper_records')
              ? 'archive'
              : sql.includes('vesper_outbox')
                ? 'receive'
                : sql === 'BEGIN'
                  ? 'begin'
                  : 'other'
    storage(label, now() - t, stream.bytesWritten - written, stream.bytesRead - read)
    return r
  })
}
process.on('exit', () => {
  const cpu = process.cpuUsage(mark)
  const out = {
    wall: Math.round(now() - t0),
    cpu: Math.round((cpu.user + cpu.system) / 1000),
    peakKiB: process.resourceUsage().maxRSS,
    backendMs: 0,
  }
  for (const pid of pids)
    try {
      const s = readFileSync('/proc/' + pid + '/stat', 'utf8').split(' ')
      if (s[1] !== '(postgres)') throw Error()
      out.backendMs += ((+s[13] + +s[14]) * 1000) / Number(process.env.TICKS)
    } catch {
      out.backendMs = null
      break
    }
  for (const [name, x] of Object.entries(counts)) {
    x.ms.sort((a, b) => a - b)
    const q = (p) => Math.round(x.ms[Math.ceil(p * x.ms.length) - 1] * 1000) / 1000
    out[name] = {
      calls: x.calls,
      sent: x.sent,
      received: x.bytes,
      ms: Math.round(x.ms.reduce((sum, b) => sum + b, 0)),
      p50: q(0.5),
      p95: q(0.95),
      max: q(1),
      over20: x.ms.filter((t) => t > 20).length,
    }
  }
  if (stats.length) out.entries = stats
  writeFileSync(process.env.STORAGE_PROBE, JSON.stringify(out, null, 2) + '\n')
})
process.once('SIGTERM', () => process.exit())
