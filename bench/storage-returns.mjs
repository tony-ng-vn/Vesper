import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { makeHouse } from './storage-prior.mjs'
import pg from 'pg'

// Books, reviews and credentials stay in the private synthetic database and
// in this one parent process. Only aggregate sizes go to the report.
async function connectFixture() {
  const url = new URL(process.env.TEST_DATABASE_URL)
  assert.equal(url.hostname, 'localhost')
  assert.equal(url.username, 'bench')
  assert.equal(url.pathname, '/postgres')
  assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
  assert.match(dirname(tmpdir()), /\/vesper-pg\.[a-zA-Z0-9]+$/)
  const client = new pg.Client({ connectionString: url.href })
  await client.connect()
  return client
}
export async function prior(tables, root) {
  const client = await connectFixture()
  try {
    let seed = 867529
    const real = Math.random
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    let db, awards
    try {
      const h = makeHouse(tables)
      db = h.db
      awards = h.play(1).awards
    } finally {
      Math.random = real
    }
    delete db.online
    delete db.presence
    for (const guest of Object.values(db.users)) {
      assert.ok(guest.lastBook.rows.length >= 10)
      assert.ok(guest.lastBook.rows.some((r) => r.gallery?.length))
      assert.ok(!guest.season && !guest.match)
    }
    await client.query(
      'CREATE TABLE vesper_house(id integer PRIMARY KEY, body json NOT NULL);CREATE TABLE vesper_records(id text PRIMARY KEY, ended bigint NOT NULL, owners text[] NOT NULL, header jsonb NOT NULL, body jsonb NOT NULL)',
    )
    await client.query('INSERT INTO vesper_house VALUES (1,$1)', [db])
    await client.query(
      "INSERT INTO vesper_records SELECT header->>'id',(header->>'ended')::bigint,owners,header,body FROM json_to_recordset($1::json) AS r(owners text[],header jsonb,body jsonb)",
      [JSON.stringify(awards)],
    )
    if (process.env.PACK === '1') {
      const { journalRow } = await import(join(root, 'scripts/journal-copy.js'))
      await journalRow(client, join(tmpdir(), 'untouched.json'), true)
      const { readBook } = await import(join(root, 'server/journals.js'))
      const migrated = (await client.query('SELECT body FROM vesper_house')).rows[0].body
      for (const user of Object.values(db.users))
        assert.deepEqual(
          readBook(migrated.users[user.id], migrated),
          JSON.parse(JSON.stringify(user.lastBook)),
        )
    }
    const { rows } = await client.query('SELECT octet_length(body::text) AS bytes FROM vesper_house')
    console.log(
      JSON.stringify({
        prior: Object.keys(db.users).length,
        tables: awards.length,
        unpacked: Buffer.byteLength(JSON.stringify(db)),
        stored: rows[0].bytes,
      }),
    )
    return Object.values(db.users).map((p) => ({ token: p.token, pieces: p.pieces, id: p.id }))
  } finally {
    await client.end()
  }
}
// The workers and relays have exited. Verify every deal link directly
// against the isolated archive, without charging those reads to the visit.
export async function auditBooks(result, root) {
  const client = await connectFixture()
  try {
    const db = (await client.query('SELECT body FROM vesper_house WHERE id=1')).rows[0].body
    const archive = new Map(
      (await client.query('SELECT id,owners FROM vesper_records')).rows.map((r) => [r.id, r.owners]),
    )
    const packed = process.env.PACK === '1' && process.env.WARM === '1'
    const { readBook } = packed
      ? await import(join(root, 'server/journals.js'))
      : { readBook: (p) => p.lastBook }
    const users = Object.values(db.users)
    assert.equal(users.length, result.size)
    const seen = new Set(),
      pages = new Set()
    let checkedOwners = 0,
      ownerLinks = 0,
      publicGalleries = 0
    for (const user of users) {
      const book = readBook(user, db)
      if (!book) continue
      checkedOwners++
      assert.equal(!!user.bookRef, packed)
      if (packed) pages.add(user.bookRef.key)
      for (const row of book.rows) {
        if (row.gallery) publicGalleries++
        const table = row.tables.find((v) => v.seeds.includes(book.seed))
        if (!table) {
          assert.equal(row.record, undefined)
          continue
        }
        const seat = table.seeds.indexOf(book.seed)
        assert.equal(archive.get(row.record)?.indexOf(user.id), seat)
        seen.add(row.record)
        ownerLinks++
      }
    }
    assert.equal(checkedOwners, result.tables * 12)
    assert.equal(seen.size, result.matches)
    assert.equal(pages.size, packed ? result.tables : 0)
    assert.equal(Object.keys(db.bookPages || {}).length, pages.size)
    return { checkedOwners, ownerLinks, publicGalleries, pages: pages.size, uniqueMatches: seen.size }
  } finally {
    await client.end()
  }
}
