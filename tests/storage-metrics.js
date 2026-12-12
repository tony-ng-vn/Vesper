// Local test preload only. Record aggregate operation counts, byte lengths and
// durations. No game data, SQL strings, addresses or credentials are reported.
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
// Cover the exact pg instance used by the server when comparing releases.
const pg = createRequire(resolve('server/index.js'))('pg')
const stats = []
const now = () => performance.now()
let start
const begin = DatabaseSync.prototype.exec
DatabaseSync.prototype.exec = function (sql) {
  const label = sql.trim().split(/\s+/, 1)[0]
  if (label === 'BEGIN') start = now()
  const result = begin.call(this, sql)
  if (start && label === 'COMMIT') {
    stats.push({ tag: 'transaction', ms: now() - start })
    start = null
  }
  return result
}
const prepare = DatabaseSync.prototype.prepare
DatabaseSync.prototype.prepare = function (sql) {
  const s = prepare.call(this, sql)
  if (/^INSERT INTO revisions/i.test(sql)) {
    const run = s.run
    s.run = function (body, ...args) {
      const t = now(),
        v = run.call(this, body, ...args)
      stats.push({ tag: 'writeHouse', ms: now() - t, bytes: Buffer.byteLength(body) })
      return v
    }
  }
  return s
}
const original = pg.Client.prototype.query
pg.Client.prototype.query = function (...args) {
  const sql = (typeof args[0] === 'string' ? args[0] : args[0].text).trim()
  const stream = this.connection.stream
  const sent = stream.bytesWritten,
    received = stream.bytesRead
  const tag =
    sql === 'BEGIN'
      ? 'begin'
      : sql === 'COMMIT'
        ? 'commit'
        : /UPDATE vesper_house/i.test(sql)
          ? 'writeHouse'
          : /FROM vesper_house/i.test(sql)
            ? 'lockHouse'
            : /vesper_outbox/.test(sql)
              ? sql.startsWith('INSERT')
                ? 'sendRemote'
                : 'readRemote'
              : /vesper_records/i.test(sql)
                ? sql.startsWith('INSERT')
                  ? 'writeReview'
                  : 'readReview'
                : 'other'
  const t = now()
  if (tag === 'begin') start = t
  const res = original.apply(this, args)
  if (!res?.then) return res
  return res.then((value) => {
    const elapsed = now()
    stats.push({
      tag,
      ms: elapsed - t,
      sent: stream.bytesWritten - sent,
      received: stream.bytesRead - received,
    })
    if (tag === 'commit' && start) {
      stats.push({ tag: 'transaction', ms: elapsed - start })
      start = null
    }
    return value
  })
}
if (process.send)
  process.on('message', (msg) => {
    if (msg === 'statistics') process.send(stats.splice(0))
  })
