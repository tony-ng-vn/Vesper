// Synthetic Vesper 2.4 house from a63314a, after the host sealed a seven
// at a private three-guest survival table. Stable test IDs replace random
// keys. Keep this old save independent of the current dealer and serializer.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { house } from '../server/network.js'
import { openStore } from '../server/sqlite.js'
import { decisions, playerRecord } from '../server/records.js'

test('a sealed 2.4 survival table resumes, scores and retains its original private records', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1770451210000 })
  const dir = mkdtempSync(join(tmpdir(), 'vesper-upgrade-'))
  const path = join(dir, 'house.json')
  let store
  t.after(() => {
    store?.close()
    rmSync(dir, { recursive: true, force: true })
  })
  copyFileSync(new URL('./fixtures/house-v24.json', import.meta.url), path)
  store = openStore(path)
  const game = house(store.data, new Map())
  const guests = [1, 2, 3].map((n) => {
    const guest = {
      emit(name, value) {
        if (name === 'state') this.state = structuredClone(value)
      },
      play(id) {
        const { key, rev } = this.state.match
        game.receive(this, { verb: 'act', owner: this.user, key, rev, id: String(id) })
      },
    }
    game.connect(guest, { token: 'test-ticket-' + n })
    return guest
  })
  const [a, b, c] = guests
  const { key, deadline } = a.state.match
  assert.equal(deadline, Date.now() + 80000)
  assert.equal(a.state.match.sealed, '7')
  for (const other of [b, c]) {
    assert.equal(other.state.match.sealed, null)
    assert.ok(other.state.match.play)
  }
  a.play(6) // Replaying a delayed click cannot replace the original card.
  b.play(1)
  c.play(1)
  assert.deepEqual(a.state.match.score, [0, 0, 3])
  for (let i = 1; i <= 6; i++) {
    a.play(i)
    b.play(i + 1)
    c.play(i + 1)
  }
  assert.deepEqual(a.state.match.score, [0, 0, 9])
  assert.equal(a.state.season.phase, 'duel')
  assert.equal(a.state.season.members.find((p) => p.id === a.user).pieces, 5)
  store.commit(store.data, game.completed)
  store.close()
  store = null
  store = openStore(path)
  const [row] = store.records({ user: a.user, key })
  assert.equal(row.body.events.length, 21)
  assert.deepEqual(
    playerRecord(row, a.user).events.map((e) => e.id),
    Array.from('7123456'),
  )
  assert.deepEqual(
    playerRecord(row, b.user).events.map((e) => e.id),
    Array.from('1234567'),
  )
  assert.deepEqual(store.records({ user: 'bystander', key }), [])
  assert.deepEqual([...decisions(row)], [])
  assert.equal(store.data.users[a.user].wins, 1)
})
