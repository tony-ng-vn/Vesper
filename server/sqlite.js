import { DatabaseSync } from 'node:sqlite'
import { readFileSync, existsSync, chmodSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { hasReviewSeals, installReviewSeals, readReview, sealReview } from './review-integrity.js'
const checksum = (s) => createHash('sha256').update(s).digest('hex')

export function openStore(path = process.env.VESPER_SAVE || './.vesper.json') {
  const file = path.endsWith('.json') ? path + '.sqlite' : path
  const db = new DatabaseSync(file)
  try {
    chmodSync(file, 0o600)
    return initialize(db, file === path ? null : path)
  } catch (e) {
    db.close()
    throw e
  }
}

function initialize(db, legacy) {
  db.exec(`PRAGMA journal_mode=WAL;
  PRAGMA synchronous=FULL;
  PRAGMA busy_timeout=3000;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS vesper_records(id text primary key, ended integer not null, owners text not null, header text not null, body text not null);
  CREATE INDEX IF NOT EXISTS vesper_records_time ON vesper_records(ended DESC);
  CREATE TABLE IF NOT EXISTS revisions(id integer primary key, body text not null, hash text not null, created integer not null);
  CREATE TABLE IF NOT EXISTS vesper_recent_records(id text primary key references vesper_records(id) on delete cascade, revision integer not null);
  `)
  const write = db.prepare('INSERT INTO revisions(body,hash,created) VALUES (?,?,?)')
  const latest = db.prepare('SELECT MAX(id) AS id FROM revisions')
  let id = null,
    data,
    good
  // Keep the latest ID for the writer guard even if that revision is
  // damaged. Read older bodies only when a checksum fails.
  for (const row of db.prepare('SELECT id,body,hash FROM revisions ORDER BY id DESC').iterate()) {
    id ??= row.id
    if (checksum(row.body) !== row.hash) continue
    good = row
    break
  }
  if (id !== null) {
    if (!good) throw Error('Vesper save is corrupt. Restore the last backup.')
    data = JSON.parse(good.body)
  } else if (legacy && existsSync(legacy)) data = JSON.parse(readFileSync(legacy, 'utf8'))
  if (data && (!data.users || !data.matches || !data.lobbies || !data.seasons))
    throw Error('Unknown save format')

  function transact(work) {
    db.exec('BEGIN IMMEDIATE')
    try {
      if (latest.get().id !== id)
        throw Error('Another writer opened this house. Use PostgreSQL for multiple servers.')
      const next = work()
      db.exec('COMMIT')
      id = next
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }

  // Older archives stored the seat owners as a JSON array. Materialize only
  // their guest IDs once, so paging no longer scans unrelated private games.
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='vesper_participants'").get())
    transact(() => {
      db.exec(`CREATE TABLE vesper_participants(
        owner text not null, id text not null references vesper_records(id) on delete cascade,
        ended integer not null, primary key(owner,id)) WITHOUT ROWID;
        CREATE INDEX vesper_history ON vesper_participants(owner, ended DESC, id DESC);
        CREATE INDEX vesper_participant_game ON vesper_participants(id);
        INSERT OR IGNORE INTO vesper_participants(owner,id,ended)
          SELECT j.value,r.id,r.ended FROM vesper_records r, json_each(r.owners) j WHERE j.type = 'text';`)
      return id
    })
  if (!hasReviewSeals(db))
    transact(() => {
      installReviewSeals(db)
      return id
    })

  // A damaged latest snapshot may already have a final review for a game
  // that is still in progress at the last valid revision. Retain its bytes
  // separately for the operator. Otherwise it can reveal the lost outcome
  // early and prevent the replayed game from saving its real ending.
  if (good && good.id !== id) {
    console.warn('Using previous verified revision', good.id)
    transact(() => {
      const next = write.run(good.body, good.hash, Date.now()).lastInsertRowid
      detachLaterHistory(db, good.id, next, data)
      return next
    })
  }

  const add = db.prepare('INSERT INTO vesper_records VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
  const latestRecord = db.prepare('INSERT INTO vesper_recent_records VALUES(?,?)')
  const seal = db.prepare('UPDATE vesper_review_seals SET metadata=?,payload=? WHERE id=?')
  const brief = 'r.id,r.ended,r.owners,r.header,v.id AS sealedId,v.metadata,v.payload'
  const archive = `FROM vesper_participants p JOIN vesper_records r ON r.id=p.id
    LEFT JOIN vesper_review_seals v ON v.id=r.id WHERE p.owner=?`
  const byGuest = db.prepare(`SELECT ${brief} ${archive}
    ORDER BY p.ended DESC,p.id DESC LIMIT 16 OFFSET ?`)
  const detail = db.prepare(`SELECT ${brief}, r.body ${archive} AND p.id=?`)
  let warned = false
  function records({ user, key, offset = 0 }) {
    const rows = key ? detail.all(user, key) : byGuest.all(user, offset)
    const list = []
    for (const row of rows) {
      try {
        const review = readReview(row)
        if (review.owners.includes(user)) list.push(review)
      } catch {
        if (!warned)
          console.warn('Withheld an unverified review. Check the archive against a previous backup.')
        warned = true
      }
    }
    return list
  }

  // Quarantining damaged revisions creates gaps in the sequence. Retain
  // three verified snapshots even when their IDs are not consecutive.
  const prune = db.prepare(
    'DELETE FROM revisions WHERE id < (SELECT id FROM revisions ORDER BY id DESC LIMIT 1 OFFSET 2)',
  )
  const pruneRecords = db.prepare(
    'DELETE FROM vesper_recent_records WHERE revision <= (SELECT MIN(id) FROM revisions)',
  )
  function commit(state, completed = []) {
    const body = JSON.stringify(state)
    transact(() => {
      const next = write.run(body, checksum(body), Date.now()).lastInsertRowid
      for (const row of completed) {
        const { id: key, ended } = row.header
        const owners = JSON.stringify(row.owners)
        const header = JSON.stringify(row.header)
        const moves = JSON.stringify(row.body)
        const inserted = add.run(key, ended, owners, header, moves)
        if (!inserted.changes) continue
        latestRecord.run(key, next)
        const { meta, data } = sealReview({ id: key, ended, owners, header, body: moves })
        if (!seal.run(meta, data, key).changes) throw Error('Could not verify the completed review.')
      }
      prune.run()
      pruneRecords.run()
      return next
    })
  }
  if (data && id === null) commit(data)
  return { data, records, commit, close: () => db.close() }
}

function detachLaterHistory(db, good, restored, state) {
  db.exec(`CREATE TABLE IF NOT EXISTS vesper_damaged_revisions AS SELECT * FROM revisions WHERE 0;
    CREATE TABLE IF NOT EXISTS vesper_detached_records AS
    SELECT r.*, 0 AS recovered_at FROM vesper_records r WHERE 0;`)
  const copy = db.prepare(
    'INSERT INTO vesper_detached_records SELECT r.*,? FROM vesper_records r WHERE id=?',
  )
  const remove = db.prepare('DELETE FROM vesper_records WHERE id=?')
  const recent = db.prepare('SELECT id FROM vesper_recent_records WHERE revision>?').all(good)
  // For pre-2.4 data there is no revision tag. A live game in a verified
  // snapshot cannot also have a completed record with the same match ID.
  const keys = new Set(recent.map((r) => r.id))
  for (const [key, m] of Object.entries(state.matches)) if (!m.closed) keys.add(key)
  for (const key of keys) if (copy.run(restored, key).changes) remove.run(key)
  db.prepare('INSERT INTO vesper_damaged_revisions SELECT * FROM revisions WHERE id>? AND id<?').run(
    good,
    restored,
  )
  db.prepare('DELETE FROM revisions WHERE id>? AND id<?').run(good, restored)
}
