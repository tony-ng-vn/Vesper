import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { openStore } from '../server/sqlite.js'
import { createHash } from 'node:crypto'
import { testDirectory } from './test-directory.js'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
const file = (t) => join(testDirectory(t), 'house.sqlite')
const state = (matches = {}) => ({ users: {}, lobbies: {}, seasons: {}, matches })
const row = (id, guest = 'a', ended = 1, action = '2') => ({
  header: { id, ended },
  owners: [guest, null],
  body: { events: [{ seat: 0, id: action }] },
})
const read = (db, user = 'a', key, offset = 0) => db.records({ user, key, offset })
function damage(path, count = 1) {
  const edit = new DatabaseSync(path)
  edit
    .prepare(
      "UPDATE revisions SET hash='broken' WHERE id IN (SELECT id FROM revisions ORDER BY id DESC LIMIT ?)",
    )
    .run(count)
  edit.close()
}

test('A legacy JSON save imports once and cannot conceal a damaged SQLite save', (t) => {
  const path = join(testDirectory(t), 'journey.json')
  const seated = state({ X: { sealed: 7 } })
  writeFileSync(path, JSON.stringify(seated))
  const first = openStore(path)
  assert.deepEqual(first.data, seated)
  first.close()
  writeFileSync(path, JSON.stringify(state()))
  const returning = openStore(path)
  assert.deepEqual(returning.data, seated)
  returning.close()
  damage(path + '.sqlite')
  assert.throws(() => openStore(path), /corrupt/)
})

test('SQLite damage fallback detaches newer reviews from a still-running game without losing original bytes', (t) => {
  const path = file(t),
    original = openStore(path)
  original.commit(state(), [row('earlier')])
  original.commit(state({ X: { sealed: 7 } }))
  original.commit(state(), [row('X', 'a', 2, '7')])
  original.close()
  damage(path)
  const warnings = t.mock.method(console, 'warn', () => {})
  const store = openStore(path)
  assert.ok(warnings.mock.calls.length)
  assert.deepEqual(store.data, state({ X: { sealed: 7 } }))
  assert.deepEqual(read(store, 'a', 'X'), [])
  assert.equal(read(store, 'a', 'earlier').length, 1)
  store.commit(state(), [row('X', 'a', 3, '5')])
  store.close()
  const back = openStore(path)
  assert.deepEqual(read(back, 'a', 'X'), [row('X', 'a', 3, '5')])
  assert.deepEqual(
    read(back).map((v) => v.header.id),
    ['X', 'earlier'],
  )
  assert.deepEqual(read(back, 'b'), [])
  back.close()
  const audit = new DatabaseSync(path, { readOnly: true })
  const prior = audit.prepare('SELECT body FROM vesper_detached_records WHERE id=?').get('X')
  assert.equal(prior.body, JSON.stringify(row('X', 'a', 2, '7').body))
  assert.equal(audit.prepare('SELECT count(*) AS n FROM vesper_damaged_revisions').get().n, 1)
  audit.close()
})

test('rolling back two revisions hides results created entirely inside the lost interval', (t) => {
  const path = file(t),
    db = openStore(path)
  db.commit(state(), [row('keep')])
  db.commit(state(), [row('unconfirmed')])
  db.commit(state(), [row('outdated')])
  db.close()
  damage(path, 2)
  t.mock.method(console, 'warn', () => {})
  const restored = openStore(path)
  assert.deepEqual(
    read(restored).map((r) => r.header.id),
    ['keep'],
  )
  restored.close()
  const again = openStore(path)
  assert.deepEqual(
    read(again).map((r) => r.header.id),
    ['keep'],
  )
  again.close()
})

test('legacy archives gain a guest timeline without rebuilding profiles or mixing owners', (t) => {
  const path = file(t),
    legacy = new DatabaseSync(path)
  legacy.exec(
    'CREATE TABLE vesper_records(id text primary key, ended integer not null, owners text not null, header text not null, body text not null); CREATE TABLE revisions(id integer primary key, body text not null, hash text not null, created integer not null)',
  )
  const data = JSON.stringify(state())
  legacy
    .prepare('INSERT INTO revisions VALUES(1,?,?,0)')
    .run(data, createHash('sha256').update(data).digest('hex'))
  const old = legacy.prepare('INSERT INTO vesper_records VALUES(?,?,?,?,?)')
  for (let i = 0; i < 60; i++) {
    const r = row('record' + String(i).padStart(2, '0'), i % 2 ? 'a' : 'b', Math.floor(i / 4))
    old.run(
      r.header.id,
      r.header.ended,
      JSON.stringify(r.owners),
      JSON.stringify(r.header),
      JSON.stringify(r.body),
    )
  }
  legacy.close()
  const db = openStore(path)
  assert.deepEqual(
    read(db)
      .slice(0, 3)
      .map((r) => r.header.id),
    ['record59', 'record57', 'record55'],
  )
  assert.equal(read(db).length, 16)
  assert.equal(read(db, 'a', null, 15).length, 15)
  assert.equal(read(db, 'a', 'record58').length, 0)
  assert.deepEqual(read(db, 'b', 'record58'), [row('record58', 'b', 14)])
  db.commit(state(), [row('new', 'b', 100)])
  db.close()
  const second = openStore(path)
  assert.equal(read(second, 'b')[0].header.id, 'new')
  assert.deepEqual(read(second, 'a', 'new'), [])
  second.close()
  const check = new DatabaseSync(path, { readOnly: true })
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM vesper_participants').get().n, 61)
  check.close()
})

test('three damaged revisions refuse to start, while writer contention preserves the first writer', (t) => {
  const path = file(t),
    first = openStore(path),
    second = openStore(path)
  first.commit(state(), [row('real')])
  assert.throws(() => second.commit(state(), [row('other')]), /Another writer/)
  second.close()
  assert.deepEqual(
    read(first).map((r) => r.header.id),
    ['real'],
  )
  first.commit(state())
  first.commit(state())
  first.close()
  damage(path, 3)
  assert.throws(() => openStore(path), /corrupt/)
})

test('a second damaged write after recovery can still use the third verified snapshot', (t) => {
  const path = file(t),
    original = openStore(path)
  original.commit(state({ initial: {} }), [row('keep')])
  original.commit(state({ one: {} }), [row('one')])
  original.commit(state({ two: {} }), [row('two')])
  original.close()
  damage(path, 2)
  t.mock.method(console, 'warn', () => {})
  const recovered = openStore(path)
  recovered.commit(state({ three: {} }), [row('three')])
  recovered.close()
  const audit = new DatabaseSync(path, { readOnly: true })
  assert.equal(audit.prepare('SELECT COUNT(*) AS n FROM revisions').get().n, 3)
  audit.close()
  damage(path, 2)
  const again = openStore(path)
  assert.deepEqual(again.data, state({ initial: {} }))
  assert.deepEqual(
    read(again).map((r) => r.header.id),
    ['keep'],
  )
  again.close()
})
