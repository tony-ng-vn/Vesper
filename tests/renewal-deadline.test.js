import test from 'node:test'
import assert from 'node:assert/strict'
import { house, emptyHouse } from '../server/network.js'
import { bookFormat } from '../public/stream.js'
import { tableArrival } from '../public/plan.js'

function orders(items) {
  if (!items.length) return [[]]
  return items.flatMap((next) => orders(items.filter((v) => v !== next)).map((rest) => [next, ...rest]))
}

// The first connection may still be alive when its replacement arrives.
// The server clock, socket ownership and recorded revision decide the play.
test('last-millisecond commitments survive every tick, delivery and renewal ordering exactly once', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const schedules = orders(['renew', 'drop', 'tick', 'submit'])
  for (const offset of [-1, 0, 1, 4000])
    for (const order of schedules) {
      const trace = offset + 'ms ' + order.join(' ')
      const h = house(emptyHouse(), new Map())
      function join(old) {
        const guest = {
          emit(name, body) {
            if (name === 'welcome') {
              this.token = body.token
              this.book = body.edition || old?.book
              if (old) assert.ok(!body.book && !body.catalog, trace)
            }
            if (name === 'state') this.s = structuredClone(body)
          },
          send(verb, data) {
            h.receive(this, { verb, owner: this.user, ...data })
          },
        }
        h.connect(guest, { token: old?.token, book: old?.book || bookFormat })
        return guest
      }
      const host = join()
      const original = join()
      host.send('move', tableArrival('crown'))
      host.send('create', { game: 'crown', mode: 'private' })
      original.send('join', { code: host.s.lobby.key })
      const { key, rev, seat, deadline } = original.s.match
      const pending = { key, rev, seat, id: '6' }
      host.send('act', { key, rev, seat: host.s.match.seat, id: '7' })
      assert.equal(original.s.match.sealed, null, trace)
      t.mock.timers.tick(deadline + offset - Date.now())
      let current = original
      for (const step of order) {
        if (step === 'renew') current = join(original)
        else if (step === 'drop') h.disconnect(original)
        else if (step === 'submit') current.send('act', pending)
        else h.tick()
      }
      // A delayed browser may send its unacknowledged command after a stale
      // first snapshot. Neither that nor the superseded socket may change it.
      t.mock.timers.tick(5000)
      original.send('resign', { key })
      current.send('act', pending)
      current.send('act', { ...pending, id: '5' })
      h.tick()
      const before = (a, b) => order.indexOf(a) < order.indexOf(b)
      const accepted = offset < 0 && (before('renew', 'submit') || before('submit', 'drop'))
      assert.equal(current.s.match.over, !accepted, trace)
      assert.equal(current.s.match.rev, Number(accepted), trace)
      if (accepted) {
        assert.ok(current.s.match.deadline > Date.now() + 80000, trace)
        assert.equal(current.s.match.sealed, null, trace)
      }
      current.send('resign', { key })
      h.tick()
      assert.equal(h.completed.length, 1, trace)
      const [record] = h.completed
      assert.equal(record.header.reason, accepted ? 'resigned' : 'timeout', trace)
      assert.deepEqual(
        record.body.events.map((e) => (e.type === 'move' ? e.id : e.type)),
        accepted ? ['7', '6', 'resign'] : ['7', 'timeout'],
        trace,
      )
      assert.equal(current.s.me.ledger.crown.losses, 1, trace)
      assert.equal(current.s.me.ledger.crown.moves, Number(accepted), trace)
      assert.equal(host.s.me.ledger.crown.wins, 1, trace)
    }
})
