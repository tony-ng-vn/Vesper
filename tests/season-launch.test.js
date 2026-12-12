import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyHouse, house } from '../server/network.js'
import { createSeason } from '../server/survival.js'
import { receipts } from '../server/vault.js'

test('One public scoreboard after unattended tables settle, with a recoverable preview', () => {
  for (const mode of ['direct', 'worker', 'preview']) {
    const db = emptyHouse()
    const vault = mode === 'preview' ? receipts('09'.repeat(32)) : undefined
    const h = house(db, new Map(), vault, mode === 'worker')
    const states = []
    const p = {
      emit(k, value) {
        if (k === 'state') states.push(structuredClone(value))
      },
    }
    h.connect(p)
    const guest = db.users[p.user]
    guest.season = 'matchday'
    const t = (db.seasons.matchday = {
      ...createSeason([guest], { count: 8, group: false, playlist: ['goats'] }),
      key: guest.season,
    })
    states.length = 0
    h.receive(p, { verb: 'ready', key: t.key })
    assert.equal(states.length, 1)
    const { season, match, receipt } = states[0]
    assert.equal(match.key, guest.match)
    assert.equal(season.tables.length, 4)
    assert.equal(season.tables.filter((m) => m.over).length, 3)
    assert.equal(season.matches, undefined)
    for (const m of season.tables) {
      assert.equal(m.key, undefined)
      assert.equal(m.record, undefined)
      assert.equal(m.pending, undefined)
    }
    assert.equal(h.completed.length, vault ? 0 : 3)
    if (!vault) continue
    const restored = emptyHouse()
    assert.equal(vault.recover(restored, guest.token, receipt).id, guest.id)
    assert.equal(restored.users[guest.id].match, guest.match)
    assert.equal(restored.seasons.matchday.matches.length, 4)
    for (const [key, m] of Object.entries(restored.matches)) {
      if (key === guest.match) continue
      assert.equal(m.closed, true)
      assert.equal(m.record, undefined)
    }
  }
})
