// Stop every writer first. SQLite creates a new file. PostgreSQL takes a
// private copy of the original row before replacing that row in a transaction.
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import {
  existsSync,
  linkSync,
  mkdtempSync,
  openSync,
  closeSync,
  writeFileSync,
  fsyncSync,
  rmSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { pathToFileURL } from 'node:url'
import pg from 'pg'
import { snapshot, verify } from './backup.js'
import { journalFormat, readBook, saveBooks } from '../server/journals.js'

const digest = (s) => createHash('sha256').update(s).digest('hex')

function convert(body, compact) {
  const db = JSON.parse(body)
  if (!db.users || !db.matches || !db.lobbies || !db.seasons) throw Error('Unknown house format')
  if (db.bookFormat != null && db.bookFormat !== journalFormat) throw Error('Unknown journal format')
  if (compact) db.bookFormat = journalFormat
  else delete db.bookFormat
  const originals = []
  for (const [id, guest] of Object.entries(db.users)) {
    if (guest.id !== id) throw Error('Unexpected owner')
    const before = readBook(guest, db)
    if (before) originals.push([guest, before])
  }
  saveBooks(db, originals)
  for (const [guest, before] of originals)
    if (!isDeepStrictEqual(readBook(guest, db), before))
      throw Error('Journal changed during conversion')
  return JSON.stringify(db)
}

export async function journalCopy(input, output, compact) {
  if (typeof compact !== 'boolean') throw Error('Specify a format')
  const scratch = mkdtempSync(join(dirname(resolve(output)), '.vesper-journals-'))
  try {
    const target = join(scratch, 'copy.sqlite')
    await snapshot(input, target)
    const db = new DatabaseSync(target)
    try {
      db.exec('BEGIN IMMEDIATE')
      const rewrite = db.prepare('UPDATE revisions SET body=?, hash=? WHERE id=?')
      for (const row of db.prepare('SELECT id, body, hash FROM revisions').all()) {
        if (digest(row.body) !== row.hash) throw Error('Unverified revision')
        const body = convert(row.body, compact)
        rewrite.run(body, digest(body), row.id)
      }
      db.exec('COMMIT')
      if (db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get().busy) throw Error('Snapshot is busy')
    } finally {
      db.close()
    }
    const info = verify(target)
    // Never let the new file inherit an unrelated write-ahead log.
    for (const suffix of ['-wal', '-shm', '-journal'])
      if (existsSync(output + suffix)) throw Error('Destination has a SQLite sidecar')
    linkSync(target, output)
    return info
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

export async function journalRow(client, backup, compact) {
  if (typeof compact !== 'boolean') throw Error('Specify a format')
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      'SELECT body::text FROM vesper_house WHERE id=1 FOR UPDATE NOWAIT',
    )
    if (rows.length !== 1) throw Error('Missing house')
    const source = rows[0].body
    if (
      Object.values(JSON.parse(source).online || {}).some(
        (p) => !Number.isFinite(p.until) || p.until > Date.now(),
      )
    )
      throw Error('Active guests. Stop all workers and wait for leases to expire.')
    const body = convert(source, compact)
    const fd = openSync(backup, 'wx', 0o600)
    try {
      writeFileSync(fd, source)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    await client.query('UPDATE vesper_house SET body=$1 WHERE id=1', [body])
    await client.query('COMMIT')
    return { bytes: Buffer.byteLength(body) }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  }
}

async function postgres(output, compact) {
  if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL')
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    return await journalRow(client, output, compact)
  } finally {
    await client.end()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, input, destination] = process.argv.slice(2)
  if (process.argv.length !== 5 || !['pack', 'unpack'].includes(mode))
    throw Error(
      'Specify pack or unpack, an input .sqlite file or --postgres, and an unused destination',
    )
  if (input !== '--postgres' && (!input.endsWith('.sqlite') || !destination.endsWith('.sqlite')))
    throw Error('Use .sqlite filenames for source and destination')
  try {
    const compact = mode === 'pack'
    const result =
      input === '--postgres'
        ? await postgres(destination, compact)
        : await journalCopy(input, destination, compact)
    console.log('Verified journal conversion', result)
  } catch (error) {
    console.error(
      'Journal conversion failed. Check the offline copy and database before retrying.',
      error.code || error.name,
    )
    process.exitCode = 1
  }
}
