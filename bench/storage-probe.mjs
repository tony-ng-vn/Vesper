// Local fixture workers only. Record categories and counts, never query
// payloads, commands, tokens, identifiers or profile text.
import { DatabaseSync } from 'node:sqlite'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

assert.ok(process.env.STORAGE_PROBE && process.env.PORT === '0')
const pg = createRequire(resolve('server/index.js'))('pg')
const stringify = JSON.stringify,
  parse = JSON.parse,
  copy = structuredClone
const now = () => performance.now()
const probes = Object.create(null)
let batch
const timing = (name, time, bytes = 0) => {
  const x = (probes[name] ??= { ms: [], bytes: 0 })
  x.ms.push(now() - time)
  x.bytes += bytes
}
const begin = now()
const cpu = process.cpuUsage()
function shape(value) {
  if (!value || typeof value !== 'object') return 'misc'
  if (value.seasons && value.users && value.matches) return 'house'
  if (value.members && value.day) return 'season'
  if (value.me && value.now) return 'state'
  if (value.actions && value.id) return 'hand'
  if (value.owners && value.header) return 'review'
  if (Array.isArray(value) && value[0]?.owners) return 'reviews'
  if (Array.isArray(value) && value[0]?.event) return 'remote'
  return 'misc'
}
JSON.stringify = function (...args) {
  const t = now(),
    value = stringify(...args)
  timing('encode.' + shape(args[0]), t, value?.length)
  return value
}
JSON.parse = function (...args) {
  const t = now(),
    value = parse(...args)
  timing('decode.' + shape(value), t, args[0]?.length)
  return value
}
globalThis.structuredClone = function (...args) {
  const t = now(),
    value = copy(...args)
  timing('copy.' + shape(value), t)
  return value
}
const exec = DatabaseSync.prototype.exec
DatabaseSync.prototype.exec = function (sql) {
  const t = now(),
    result = exec.call(this, sql)
  if (sql.startsWith('BEGIN')) batch = t
  if (sql.startsWith('COMMIT') && batch) {
    timing('tx', batch)
    timing('commit', t)
    batch = null
  }
  return result
}
const prepare = DatabaseSync.prototype.prepare
DatabaseSync.prototype.prepare = function (sql) {
  const result = prepare.call(this, sql)
  const label = sql.startsWith('INSERT INTO revisions')
    ? 'write'
    : sql.startsWith('DELETE FROM revisions')
      ? 'prune'
      : sql.startsWith('INSERT INTO vesper_records')
        ? 'record'
        : null
  if (label) {
    const run = result.run
    result.run = function (...args) {
      const t = now(),
        value = run.apply(this, args)
      timing(label, t, label === 'write' ? Buffer.byteLength(args[0]) : 0)
      return value
    }
  }
  return result
}
const query = pg.Client.prototype.query
pg.Client.prototype.query = function (sql, ...args) {
  const t = now(),
    stream = this.connection.stream
  const sent = stream.bytesWritten,
    received = stream.bytesRead
  const result = query.call(this, sql, ...args)
  if (!result?.then) return result
  return result.then((rows) => {
    if (sql === 'BEGIN') batch = t
    if (sql === 'COMMIT' && batch) {
      timing('tx', batch)
      batch = null
    }
    const label =
      sql === 'COMMIT'
        ? 'commit'
        : sql.includes('UPDATE vesper_house')
          ? 'write'
          : sql.includes('FOR UPDATE')
            ? 'lock'
            : sql.includes('vesper_records')
              ? 'record'
              : sql.includes('vesper_outbox')
                ? 'queue'
                : 'other'
    timing(label, t, stream.bytesWritten - sent)
    timing('received.' + label, t, stream.bytesRead - received)
    return rows
  })
}
process.on('exit', () => {
  const consumed = process.cpuUsage(cpu)
  const output = {
    elapsed: Math.round(now() - begin),
    cpu: Math.round((consumed.user + consumed.system) / 1000),
    rss: process.memoryUsage().rss,
  }
  for (const [name, { ms, bytes }] of Object.entries(probes)) {
    ms.sort((a, b) => a - b)
    const q = (p) => Math.round(ms[Math.ceil(p * ms.length) - 1] * 1000) / 1000
    output[name] = {
      n: ms.length,
      totalMs: Math.round(ms.reduce((a, b) => a + b, 0)),
      bytes,
      p50: q(0.5),
      p95: q(0.95),
      max: q(1),
      over20: ms.filter((v) => v > 20).length,
    }
  }
  writeFileSync(process.env.STORAGE_PROBE, stringify(output, null, 2) + '\n')
})
if (process.env.DATABASE_URL) process.once('SIGTERM', () => process.exit())
