import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { house, emptyHouse } from '../server/network.js'
import { receipts } from '../server/vault.js'
import { tableArrival } from '../public/plan.js'

// Simulate a fresh preview instance with no shared memory. Deliberately
// withhold review acknowledgements as a storage-blocked browser would.
test('Solo programmes recover after every deal and keep the last completed chronicle', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const key = randomBytes(32).toString('hex')
  let game,
    guest,
    snapshots = 0,
    longest = 0
  function resume() {
    const old = guest
    game = house(emptyHouse(), new Map(), receipts(key))
    guest = {
      emit(name, value) {
        if (name === 'welcome') this.token = value.token
        if (name === 'state') {
          this.state = structuredClone(value)
          assert.ok(value.receipt.length <= 60000)
          snapshots++
          longest = Math.max(longest, value.receipt.length)
        }
        if (name === 'reviewSaved') {
          assert.equal(value.owner, this.user)
          if (value.review.seat != null)
            assert.ok(value.review.events.every((e) => e.seat === value.review.seat))
        }
        if (name === 'seasonBook') this.book = value
      },
    }
    game.connect(guest, { token: old?.token, receipt: old?.state.receipt })
    if (!old) return
    assert.equal(guest.user, old.user)
    assert.deepEqual(guest.state.match, old.state.match)
    assert.deepEqual(guest.state.season, old.state.season)
    assert.deepEqual(guest.state.me.ledger, old.state.me.ledger)
  }
  function send(verb, body = {}) {
    const { key, phase, day, seq } = guest.state.season || {}
    game.receive(guest, { verb, owner: guest.user, key, phase, day, seq, ...body })
  }
  resume()
  for (const edition of [1, 2, 3]) {
    send('move', tableArrival('crown'))
    send('create', { game: 'crown', mode: 'practice', config: { format: 'twelve', edition } })
    assert.equal(guest.state.season.config.edition, edition)
    while (guest.state.season.phase !== 'complete') {
      const seq = guest.state.season.seq
      assert.ok(seq <= 11)
      send('ready')
      resume()
      for (let i = 0; guest.state.season.running; i++) {
        assert.ok(i < 400, 'Pending seat could not act')
        const m = guest.state.match
        if (m.actions.length) {
          send('act', { key: m.key, seat: m.seat, rev: m.rev, id: m.actions[0].id })
          if (!m.rev) resume()
        }
        t.mock.timers.tick(1000)
        game.tick()
      }
      const result = guest.state.match
      if (result) {
        assert.equal(result.over, true)
        send('dismiss', { key: result.key })
      }
      assert.equal(guest.state.season.seq, seq + 1)
    }
    send('seasonBook')
    const book = guest.book
    assert.equal(book.edition, edition)
    assert.ok(book.winner)
    for (const row of book.rows) {
      if (row.stage === 'final') {
        assert.ok(row.gallery?.length, row.game)
        assert.deepEqual(row.gallery.at(-1).slice(0, 2), row.tables[0].score)
      } else assert.equal(row.gallery, undefined)
    }
    send('end')
    resume()
    send('seasonBook')
    assert.deepEqual(guest.book, { ...book, active: false })
  }
  t.diagnostic(
    [snapshots + ' encrypted snapshots', longest + ' characters in largest receipt'].join(', '),
  )
})
