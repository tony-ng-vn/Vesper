import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import pg from 'pg'
import { testDirectory } from './test-directory.js'
import { openStore } from '../server/sqlite.js'
import { house, emptyHouse } from '../server/network.js'
import { journalFormat, readBook, saveBooks } from '../server/journals.js'
import { journalCopy, journalRow } from '../scripts/journal-copy.js'

function fixture() {
  const data = emptyHouse()
  const h = house(data, new Map())
  for (const seat of [1, 2]) {
    const peer = { emit() {} }
    h.connect(peer)
    data.users[peer.user].lastBook = {
      edition: 3,
      seed: seat,
      winner: 1,
      members: [
        { seed: 1, name: 'Léa' },
        { seed: 2, name: '복' },
      ],
      rows: Array.from({ length: 10 }, (_, i) => ({
        stage: 'heat',
        seq: i + 1,
        record: 'private-' + seat + '-' + i,
        desk: { seed: seat },
        gallery: Array.from({ length: 2 + (i % 8) }, (_, j) => [j, i + j, 4, 5, 1]),
      })),
    }
  }
  return data
}

function collect(data, token) {
  const inbox = []
  const peer = {
    emit(name, value) {
      inbox.push({ name, value })
    },
  }
  const h = house(data, new Map())
  h.connect(peer, { token })
  h.receive(peer, { owner: peer.user, verb: 'seasonBook' })
  return inbox
}

test('An offline SQLite copy preserves every revision, owner, review link and future score field', async (t) => {
  const dir = testDirectory(t)
  const original = join(dir, 'original.sqlite'),
    packed = join(dir, 'packed.sqlite'),
    restored = join(dir, 'restored.sqlite')
  const source = fixture()
  const store = openStore(original)
  const [a, b] = Object.values(source.users)
  for (let i = 0; i < 3; i++) {
    a.pieces++
    store.commit(source)
  }
  store.close()
  const revisions = (file) => {
    const db = new DatabaseSync(file, { readOnly: true })
    try {
      return db
        .prepare('SELECT id,created,body FROM revisions ORDER BY id')
        .all()
        .map(({ body, ...rest }) => ({ ...rest, data: JSON.parse(body) }))
    } finally {
      db.close()
    }
  }
  const baseline = revisions(original)
  const stale = join(dir, 'stale.sqlite')
  writeFileSync(stale + '-wal', 'unrelated')
  await assert.rejects(journalCopy(original, stale, true), /sidecar/)
  assert.equal(readFileSync(stale + '-wal', 'utf8'), 'unrelated')
  await journalCopy(original, packed, true)
  await assert.rejects(journalCopy(original, packed, true), { code: 'EEXIST' })
  await journalCopy(packed, restored, false)
  assert.deepEqual(revisions(original), baseline)
  assert.deepEqual(revisions(restored), baseline)
  const compact = revisions(packed)
  assert.ok(JSON.stringify(compact).length < JSON.stringify(baseline).length)
  for (const { data } of compact) {
    for (const user of [a, b]) {
      const inbox = collect(data, user.token)
      assert.deepEqual(inbox.at(-1).value, { ...user.lastBook, owner: user.id, active: false })
      assert.equal(JSON.stringify(inbox).includes('bookRef'), false)
    }
    data.users[a.id].bookRef = data.users[b.id].bookRef
    const denied = collect(data, a.token)
    assert.equal(denied.at(-1).name, 'notice')
    assert.ok(!denied.some((m) => m.name === 'seasonBook'))
  }
})

test('A journal survives the next tournament until its last reader finishes', () => {
  const data = fixture()
  data.bookFormat = journalFormat
  const [a, b] = Object.values(data.users)
  const first = a.lastBook,
    second = b.lastBook
  saveBooks(data, [
    [a, first],
    [b, second],
  ])
  assert.equal(a.bookRef.key, b.bookRef.key)
  const old = a.bookRef.key
  const next = { ...first, edition: 1 }
  saveBooks(data, [[a, next]])
  assert.deepEqual(readBook(b, data), second)
  const newer = a.bookRef.key
  assert.notEqual(newer, old)
  data.bookPages[old] = data.bookPages[newer]
  assert.throws(() => readBook(b, data), /Unverified/)
  saveBooks(data, [[b, { ...second, edition: 1 }]])
  assert.deepEqual(Object.keys(data.bookPages), [newer])
  assert.deepEqual(readBook(a, data), next)
  assert.equal(readBook(b, data).rows[0].record, second.rows[0].record)
})

test('A large new journal stays readable. Oversized compressed notes are withheld.', () => {
  const data = fixture()
  data.bookFormat = journalFormat
  const [a] = Object.values(data.users)
  const original = a.lastBook
  saveBooks(data, [[a, original]])
  const huge = { ...original, extra: 'z'.repeat(300000) }
  const notes = original.rows.map(() => ({}))
  notes[0].desk = huge.extra
  a.bookRef.notes = gzipSync(JSON.stringify([a.id, a.bookRef.key, original.seed, notes])).toString(
    'base64url',
  )
  assert.throws(() => readBook(a, data), /Unverified/)
  saveBooks(data, [[a, huge]])
  assert.deepEqual(readBook(a, data), huge)
  assert.equal(data.bookPages, undefined)
})

test(
  'PostgreSQL conversion refuses active leases and existing backups, rolls back and round trips',
  {
    skip: !process.env.TEST_DATABASE_URL || process.env.VESPER_JOURNAL_TEST !== '1',
  },
  async (t) => {
    const dir = testDirectory(t),
      backup = join(dir, 'before.json')
    const url = new URL(process.env.TEST_DATABASE_URL)
    assert.equal(url.hostname, 'localhost')
    assert.equal(url.username, 'bench')
    assert.match(url.searchParams.get('host'), /\/vesper-pg\.[a-zA-Z0-9]+$/)
    const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL })
    await client.connect()
    t.after(() => client.end())
    await client.query('CREATE TEMP TABLE vesper_house(id integer PRIMARY KEY,body json NOT NULL)')
    const original = fixture()
    await client.query('INSERT INTO vesper_house VALUES(1,$1)', [
      { ...original, online: { a: { until: Date.now() + 60000 } } },
    ])
    await assert.rejects(journalRow(client, backup, true), /Active guests/)
    await client.query('UPDATE vesper_house SET body=$1', [original])
    await journalRow(client, backup, true)
    const row = async () => (await client.query('SELECT body FROM vesper_house')).rows[0].body
    const packed = await row()
    assert.deepEqual(JSON.parse(readFileSync(backup)), original)
    await assert.rejects(journalRow(client, backup, false), { code: 'EEXIST' })
    assert.deepEqual(await row(), packed)
    await journalRow(client, join(dir, 'packed.json'), false)
    assert.deepEqual(await row(), original)
  },
)
