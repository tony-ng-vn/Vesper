// Server operator utility. Stream JSON Lines with no client-facing export route.
// --output publishes only a complete file and refuses to replace an existing one.
import { once } from 'node:events'
import { link, mkdtemp, open, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { games } from '../server/games.js'
import { decisions } from '../server/records.js'
import {
  archiveQuery,
  verifyArchive,
  readReview,
  verifiedSnapshot,
} from '../server/review-integrity.js'

const [game, option, destination, ...extra] = process.argv.slice(2)
if (!Object.hasOwn(games, game)) throw Error('Supply one registered game ID, e.g. crown')
if (option !== undefined && (option !== '--output' || !destination || extra.length))
  throw Error('Expected a game ID and optionally --output /private/decisions.jsonl')
async function exportGame(file) {
  async function write(row) {
    if (row.header.partial) return
    for (const item of decisions(row)) {
      const line = JSON.stringify(item) + '\n'
      if (file) await file.writeFile(line)
      else if (!process.stdout.write(line)) await once(process.stdout, 'drain')
    }
  }
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg')
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
    await db.connect()
    try {
      await db.query('BEGIN READ ONLY')
      await db.query(
        "DECLARE examples NO SCROLL CURSOR FOR SELECT header,body FROM vesper_records WHERE header->>'game'=$1 ORDER BY ended,id",
        [game],
      )
      for (;;) {
        const { rows } = await db.query('FETCH 32 FROM examples')
        if (!rows.length) break
        for (const row of rows) await write(row)
      }
      await db.query('COMMIT')
    } finally {
      await db.end()
    }
  } else {
    const { DatabaseSync } = await import('node:sqlite')
    const path = process.env.VESPER_SAVE || './.vesper.json'
    const db = new DatabaseSync(path.endsWith('.json') ? path + '.sqlite' : path, { readOnly: true })
    try {
      db.exec('BEGIN')
      // Verify before emitting a single line, in the same read snapshot.
      // Check every header because a damaged game ID can change membership.
      verifiedSnapshot(db)
      verifyArchive(db)
      const stmt = archiveQuery(db, "WHERE json_extract(r.header,'$.game')=? ORDER BY r.ended,r.id")
      for (const row of stmt.iterate(game)) await write(readReview(row))
      db.exec('COMMIT')
    } finally {
      db.close()
    }
  }
}

if (!destination) await exportGame()
else {
  const directory = await mkdtemp(join(dirname(resolve(destination)), '.vesper-export-'))
  const path = join(directory, 'decisions.jsonl')
  try {
    const file = await open(path, 'wx', 0o600)
    try {
      await exportGame(file)
      await file.sync()
    } finally {
      await file.close()
    }
    await link(path, destination)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
