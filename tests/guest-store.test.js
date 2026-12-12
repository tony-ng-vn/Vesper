import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { guestStore } from '../public/guest-store.js'
import { receipts } from '../server/vault.js'
import { emptyHouse } from '../server/network.js'

// An exhausted quota may still allow reads. Access itself can also be denied.
function area(entries = {}) {
  const values = new Map(Object.entries(entries))
  return {
    writes: 0,
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      this.writes++
      if (this.full) throw new Error('QuotaExceededError')
      values.set(key, String(value))
    },
    removeItem(key) {
      if (this.blocked) throw new Error('SecurityError')
      values.delete(key)
    },
  }
}
function fixture() {
  const db = emptyHouse()
  const vault = receipts(randomBytes(32).toString('hex'))
  const token = randomBytes(24).toString('hex')
  const other = randomBytes(24).toString('hex')
  const pack = (pieces) => vault.seal(db, { id: 'fixture', token, pieces })
  const read = (auth) => vault.recover(emptyHouse(), auth.token, auth.receipt)?.pieces
  const legacy = { vesper: token, vesperReceipt: pack(3) }
  const scope = { sessionStorage: area(legacy), localStorage: area(legacy) }
  return { token, other, scope, pack, read }
}

test('quota-full storage is readable and loading performs no write probe', () => {
  const { token, scope, read } = fixture()
  for (const store of Object.values(scope)) store.full = true
  const guest = guestStore(scope)
  assert.ok(guest.initial.token === token)
  assert.equal(read(guest.initial), 3)
  guest.welcome(token)
  assert.equal(guest.saved, true)
  assert.equal(scope.sessionStorage.writes + scope.localStorage.writes, 0)
})

for (const failing of ['sessionStorage', 'localStorage']) {
  test(failing + ' failure does not block a newer same-owner backup or revive an older save', () => {
    const { token, scope, pack, read } = fixture()
    const guest = guestStore(scope)
    guest.welcome(token)
    assert.ok(guest.checkpoint(token, pack(4)))
    scope[failing].full = true
    assert.ok(guest.checkpoint(token, pack(5)))
    assert.equal(read(guestStore(scope).initial), 5)
    assert.ok(guest.checkpoint(token, undefined))
    const next = guestStore(scope).initial
    assert.ok(next.token === token)
    assert.equal(next.receipt, undefined)
    assert.ok(guest.checkpoint(token, pack(6)))
    assert.equal(read(guestStore(scope).initial), 6)
  })
}

test('another profile in the shared slot remains untouched across credential rotation and saves', () => {
  const { token, other, scope, pack } = fixture()
  scope.localStorage = area({ vesper: other, vesperReceipt: 'another' })
  scope.sessionStorage.removeItem('vesperReceipt')
  const guest = guestStore(scope)
  assert.ok(guest.initial.token === token)
  assert.equal(guest.initial.receipt, undefined)
  guest.welcome(token)
  assert.ok(guest.checkpoint(token, pack(4)))
  guest.welcome(randomBytes(24).toString('hex'))
  assert.equal(guest.checkpoint(token, pack(5)), false)
  assert.equal(guestStore(scope).initial.receipt, undefined)
  assert.ok(scope.localStorage.getItem('vesper') === other)
  assert.equal(scope.localStorage.getItem('vesperReceipt'), 'another')
})

test('stale tabs, mixed owner keys and corrupt envelopes cannot replace a valid newer guest', () => {
  const { token, other, scope, pack, read } = fixture()
  const stale = guestStore(scope)
  const active = guestStore(scope)
  active.welcome(token)
  assert.ok(active.checkpoint(token, pack(7)))
  assert.equal(stale.checkpoint(token, pack(2)), false)
  assert.equal(read(guestStore(scope).initial), 7)
  scope.sessionStorage.setItem('vesperReceipt', '[damaged')
  assert.equal(read(guestStore(scope).initial), 7)
  scope.sessionStorage.setItem('vesper', other)
  scope.sessionStorage.setItem('vesperReceipt', scope.localStorage.getItem('vesperReceipt'))
  const wrong = guestStore(scope)
  assert.ok(wrong.initial.token === other)
  assert.equal(wrong.initial.receipt, undefined)
})

test('blocked access or simultaneous write failure cannot throw or consume the previous readable save', () => {
  const { token, scope, pack, read } = fixture()
  for (const area of Object.values(scope)) area.full = area.blocked = true
  const guest = guestStore(scope)
  guest.welcome(token)
  assert.equal(guest.checkpoint(token, pack(4)), false)
  guest.welcome(token)
  assert.equal(guest.saved, false)
  assert.equal(read(guestStore(scope).initial), 3)
  scope.sessionStorage.full = false
  assert.ok(guest.checkpoint(token, pack(4)))
  assert.equal(read(guestStore(scope).initial), 4)
  const denied = guestStore(
    new Proxy(
      {},
      {
        get() {
          throw new Error('Denied')
        },
      },
    ),
  )
  denied.welcome(token)
  assert.equal(denied.checkpoint(token, pack(4)), false)
  assert.equal(denied.saved, false)
})
