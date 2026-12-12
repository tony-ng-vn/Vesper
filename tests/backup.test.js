import { test } from 'node:test'
import { openStore } from '../server/sqlite.js'
import { snapshot, verify } from '../scripts/backup.js'
import { mkdtempSync, statSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'

test('A verified online backup opens independently with live moves and private match history', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'vesper-snapshot-'))
  const file = join(folder, 'game.sqlite'),
    copy = join(folder, 'copy.sqlite')
  const store = openStore(file)
  try {
    const state = { users: {}, matches: { a: { sealed: 7 } }, seasons: {}, lobbies: {} }
    const row = {
      header: { id: 'finished', ended: 10 },
      owners: ['guest'],
      body: { events: [{ seat: 0, id: '2' }] },
    }
    store.commit(state, [row])
    assert.deepEqual(await snapshot(file, copy), { revision: 1, reviews: 1, matches: 1 })
    assert.equal(statSync(copy).mode & 0o777, 0o600)
    store.commit({ ...state, matches: {} })
    await assert.rejects(snapshot(file, copy), { code: 'EEXIST' })
    assert.equal(verify(file).matches, 0)
    const other = openStore(copy)
    try {
      assert.deepEqual(other.data, state)
      assert.deepEqual(other.records({ user: 'guest', key: 'finished', offset: 0 }), [row])
      assert.equal(other.records({ user: 'visitor', key: 'finished', offset: 0 }).length, 0)
    } finally {
      other.close()
    }
    const altered = new DatabaseSync(copy)
    altered.exec("UPDATE revisions SET hash='broken'")
    altered.close()
    const next = join(folder, 'next.sqlite')
    await assert.rejects(snapshot(copy, next), /Unverified/)
    assert.equal(existsSync(next), false)
  } finally {
    store.close()
    rmSync(folder, { recursive: true, force: true })
  }
})
