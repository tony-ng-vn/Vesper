// Reproducible personal history lookup comparison. This opens a temporary
// database only. Its contents are deterministic synthetic reviews.
import { openStore } from '../server/sqlite.js'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'

const target = join(mkdtempSync(join(tmpdir(), 'vesper-index-')), 'samples.sqlite')
const users = Array.from({ length: 251 }, (_, k) => 'u' + k)
const sample = new DatabaseSync(target)
sample.exec(`BEGIN;
 CREATE TABLE vesper_records(id text primary key, ended integer not null, owners text not null, header text not null, body text not null);
 CREATE INDEX vesper_records_time ON vesper_records(ended DESC);`)
const insert = sample.prepare('INSERT INTO vesper_records VALUES(?,?,?,?,?)')
for (let k = 0; k < 20000; k++) {
  const owners = [users[k % users.length], k % 2 ? users[(k + 97) % users.length] : null]
  const header = {
    id: 'm' + k,
    started: k,
    ended: k + 1,
    game: 'crown',
    mode: 'practice',
    moves: 14,
    winner: 0,
    score: [4, 1],
  }
  const body = { events: [{ type: 'move', seat: 0, id: '1' }] }
  insert.run(
    header.id,
    header.ended,
    JSON.stringify(owners),
    JSON.stringify(header),
    JSON.stringify(body),
  )
}
sample.exec('COMMIT')
sample.close()
const start = performance.now()
const current = openStore(target)
console.log('Initial migration of 20,000 reviews in ms', (performance.now() - start).toFixed(1))
const db = new DatabaseSync(target, { readOnly: true })
const sql = db.prepare(`SELECT owners,header FROM vesper_records
  WHERE EXISTS (SELECT 1 FROM json_each(owners) WHERE value=?)
  ORDER BY ended DESC,id DESC LIMIT 16 OFFSET ?`)
const legacy = ({ user, offset }) =>
  sql.all(user, offset).map((r) => ({
    owners: JSON.parse(r.owners),
    header: JSON.parse(r.header),
    body: undefined,
  }))
const sizes = [[], []]
for (let j = 0; j < 54; j++) {
  let check
  for (const i of [j % 2, (j + 1) % 2]) {
    const read = [legacy, current.records][i],
      request = { user: 'u' + j, offset: 45 }
    const start = performance.now()
    const list = read(request)
    const elapsed = performance.now() - start
    assert.equal(list.length, 16)
    if (check) assert.deepEqual(list, check)
    else check = list
    if (j > 2) sizes[i].push(elapsed)
  }
}
for (const [n, times] of sizes.entries()) {
  times.sort((a, b) => a - b)
  console.log(
    n ? '2.4 indexed' : '2.3 query',
    times.length,
    'median ms',
    times[25].toFixed(3),
    'p95',
    times[48].toFixed(3),
  )
}
db.close()
current.close()
