// A saved review has two checksums. The first protects ownership, settlement
// and the fields needed to page history without fetching all move bodies.
// The second binds those exact fields to the full decision stream.
// This detects damaged data. It does not authenticate a database operator.
import { createHash } from 'node:crypto'
const hash = (text) => createHash('sha256').update(text).digest('hex')
const metadata = ({ id, ended, owners, header }) => hash(JSON.stringify([id, ended, owners, header]))
const payload = (meta, body) => hash(meta + '\n' + body)
export function sealReview(row) {
  const meta = metadata(row)
  return { meta, data: payload(meta, row.body) }
}

export function hasReviewSeals(db) {
  return !!db
    .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='vesper_review_seals'")
    .get()
}

export function installReviewSeals(db) {
  // A 2.3 writer can still use its original INSERT with all five columns.
  // Its new rows are explicitly unsealed and must be checked structurally.
  db.exec(`
 CREATE TABLE vesper_review_seals (
   id text primary key references vesper_records(id) on delete cascade,
   metadata text, payload text,
   check((metadata is null) = (payload is null))
 ) WITHOUT ROWID;
 INSERT INTO vesper_review_seals(id) SELECT id FROM vesper_records;
 CREATE TRIGGER vesper_review_insert AFTER INSERT ON vesper_records
 BEGIN
   INSERT INTO vesper_review_seals(id) VALUES(NEW.id);
   INSERT OR IGNORE INTO vesper_participants(owner,id,ended)
     SELECT DISTINCT value, NEW.id, NEW.ended FROM json_each(NEW.owners) WHERE type='text';
 END;`)
}

export function readReview(row) {
  // Do not put malformed JSON or private move snippets in process logs.
  try {
    if (Object.hasOwn(row, 'sealedId') && row.sealedId !== row.id) throw Error()
    if (row.metadata != null || row.payload != null) {
      if (
        row.metadata !== metadata(row) ||
        typeof row.payload !== 'string' ||
        (row.body != null && row.payload !== payload(row.metadata, row.body))
      )
        throw Error()
    }
    const owners = JSON.parse(row.owners),
      header = JSON.parse(row.header)
    if (
      !Array.isArray(owners) ||
      !owners.every((v) => v === null || typeof v === 'string') ||
      header.id !== row.id ||
      header.ended !== row.ended
    )
      throw Error()
    const body = row.body == null ? undefined : JSON.parse(row.body)
    if (row.body != null && !Array.isArray(body.events)) throw Error()
    return { owners, header, body }
  } catch {
    throw Error('Unverified match review. Check the archive against a previous backup.')
  }
}

// Read-only tools must support a pristine 2.3 file without migrating it.
export function archiveQuery(db, suffix = '') {
  const seals = hasReviewSeals(db)
  return db.prepare(`SELECT r.* ${seals ? ', v.id AS sealedId, v.metadata, v.payload' : ''}
   FROM vesper_records r ${seals ? 'LEFT JOIN vesper_review_seals v ON v.id=r.id' : ''} ${suffix}`)
}

// A review can belong to a damaged revision even when its bytes are
// intact. Refuse to publish a future result until recovery has run.
export function verifiedSnapshot(db) {
  const r = db.prepare('SELECT * FROM revisions ORDER BY id DESC LIMIT 1').get()
  if (!r || hash(r.body) !== r.hash) throw Error('Unverified latest revision')
  const state = JSON.parse(r.body)
  if (!state.users || !state.lobbies || !state.seasons || !state.matches)
    throw Error('Unknown house format')
  return { revision: r.id, matches: Object.keys(state.matches).length }
}

// Used only by offline tooling. Stream one row at a time, including on a
// pristine 2.3 archive that has neither derived table.
export function verifyArchive(db) {
  if (db.prepare('PRAGMA foreign_key_check').get()) throw Error('Unverified review references')
  const index =
    hasReviewSeals(db) && db.prepare('SELECT owner,ended FROM vesper_participants WHERE id=?')
  let reviews = 0
  for (const row of archiveQuery(db).iterate()) {
    const { owners } = readReview(row)
    if (index) {
      const expected = new Set(owners.filter((id) => id !== null))
      const actual = index.all(row.id)
      if (
        actual.length !== expected.size ||
        actual.some((p) => p.ended !== row.ended || !expected.has(p.owner))
      )
        throw Error('Unverified review membership')
    }
    reviews++
  }
  return reviews
}
