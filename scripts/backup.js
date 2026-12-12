// Snapshot a live, single-node Vesper house, including committed WAL pages.
// Only publish a completely checked file. The hard link refuses replacement.
import { backup, DatabaseSync } from 'node:sqlite'
import { mkdtempSync, linkSync, rmSync, chmodSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { verifyArchive, verifiedSnapshot } from '../server/review-integrity.js'

export function verify(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
      throw Error('SQLite validation failed')
    return { ...verifiedSnapshot(db), reviews: verifyArchive(db) }
  } finally {
    db.close()
  }
}

export async function snapshot(source, destination) {
  const directory = mkdtempSync(join(dirname(resolve(destination)), '.vesper-backup-'))
  try {
    const file = join(directory, 'copy.sqlite')
    const db = new DatabaseSync(source, { readOnly: true })
    try {
      await backup(db, file, { rate: 256 })
    } finally {
      db.close()
    }
    chmodSync(file, 0o600)
    const result = verify(file)
    linkSync(file, destination)
    return result
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.DATABASE_URL)
    throw Error('This tool is for SQLite. Use your PostgreSQL provider’s backup service.')
  const input = process.env.VESPER_SAVE || './.vesper.json'
  const output = process.argv[2]
  if (!output || !output.endsWith('.sqlite'))
    throw Error('Specify an unused output path ending in .sqlite')
  console.log(
    'Verified backup',
    await snapshot(input.endsWith('.json') ? input + '.sqlite' : input, output),
  )
}
