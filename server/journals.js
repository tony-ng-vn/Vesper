import { gzipSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

export const journalFormat = 'shared-gzip-v1'
const maxOutputLength = 128 * 1024
const digest = (data) => createHash('sha256').update(data).digest('base64url')
const pack = (data) => gzipSync(data).toString('base64url')
function unpack(text) {
  if (!text || typeof text !== 'string' || text.length > 2 * maxOutputLength) throw Error()
  const bytes = Buffer.from(text, 'base64url')
  if (bytes.toString('base64url') !== text) throw Error()
  return gunzipSync(bytes, { maxOutputLength })
}

// Consume only the dealer's final projection for each owner. Identical
// pages share one immutable copy. Different views have different digests.
// Each guest's private entries bind both the owner and the exact pages.
export function saveBooks(db, books) {
  for (const [guest, book] of books) {
    delete guest.bookRef
    guest.lastBook = book
    if (db.bookFormat !== journalFormat) continue
    const { seed, rows, ...shared } = book
    const notes = []
    const pages = rows.map(({ record, desk, ...row }) => {
      notes.push({ record, desk })
      return row
    })
    const data = Buffer.from(JSON.stringify({ ...shared, rows: pages }))
    const key = digest(data)
    const privateData = Buffer.from(JSON.stringify([guest.id, key, seed, notes]))
    // A future, unusually large book can still use the original format.
    if (data.length > maxOutputLength || privateData.length > maxOutputLength) continue
    const index = (db.bookPages ??= {})
    if (!Object.hasOwn(index, key)) index[key] = pack(data)
    guest.bookRef = { key, notes: pack(privateData) }
    delete guest.lastBook
  }

  // Guests may finish a later competition with different opponents.
  // Reclaim pages only after their last reader has a newer journal.
  if (!db.bookPages) return
  const unused = new Set(Object.keys(db.bookPages))
  for (const guest of Object.values(db.users)) unused.delete(guest.bookRef?.key)
  for (const key of unused) delete db.bookPages[key]
  if (!Object.keys(db.bookPages).length) delete db.bookPages
}

export function readBook(guest, db) {
  if (guest.bookRef == null) return guest.lastBook
  try {
    const { key, notes } = guest.bookRef
    if (guest.lastBook || !Object.hasOwn(db.bookPages, key)) throw Error()
    const [owner, ref, seed, own] = JSON.parse(unpack(notes))
    if (!owner || owner !== guest.id || key !== ref || !Array.isArray(own)) throw Error()
    const source = unpack(db.bookPages[key])
    if (digest(source) !== key) throw Error()
    const { rows, ...common } = JSON.parse(source)
    if (!Array.isArray(rows) || rows.length !== own.length) throw Error()
    return { ...common, seed, rows: rows.map((r, i) => ({ ...r, ...own[i] })) }
  } catch {
    throw Error('Unverified season journal')
  }
}
