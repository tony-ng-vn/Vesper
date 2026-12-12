import { wire } from '../public/stream.js'

// An index is valid only for the same ordered set of guests. Membership
// changes reset the roster. No quantization of coordinates or angles.
function roster(before, after) {
  if (!before || before.length !== after.length) return null
  const changes = []
  for (let i = 0; i < after.length; i++) {
    const a = before[i],
      b = after[i]
    if (a.id !== b.id) return null
    if (
      a.name !== b.name ||
      a.color !== b.color ||
      a.playing !== b.playing ||
      a.busy !== b.busy ||
      a.rest !== b.rest ||
      a.holding !== b.holding ||
      (a.motion !== b.motion && JSON.stringify(a.motion) !== JSON.stringify(b.motion))
    )
      changes.push([i, b])
    else if (a.x !== b.x || a.z !== b.z || a.yaw !== b.yaw) changes.push([i, b.x, b.z, b.yaw])
  }
  return changes
}

// Only committed views reach this boundary. Track private snapshots per
// *connection*, never per room. Keep immutable field signatures because
// a player's ledger, hands, alliances and history may change in place.
export function createDelivery() {
  const sent = new WeakMap()
  let lastRoster
  return function deliver(socket, name, value) {
    if (socket.handshake.auth?.wire !== wire) return socket.emit(name, value)
    if (name === 'welcome') sent.delete(socket)
    if (name !== 'people' && name !== 'state') return socket.emit(name, value)
    let prior = sent.get(socket)
    if (!prior) sent.set(socket, (prior = {}))
    if (name === 'people') {
      const before = prior.people
      prior.people = value
      // All recipients of the same broadcast can share the comparison.
      // Keep only the latest pair, never a linked history of rosters.
      if (lastRoster?.before !== before || lastRoster?.after !== value)
        lastRoster = { before, after: value, changes: roster(before, value) }
      const changes = lastRoster.changes
      if (!changes) return socket.emit(name, value)
      if (changes.length) socket.emit('roster', changes)
      return
    }
    const signatures = {}
    const changes = { now: value.now }
    for (const key of Object.keys(value)) {
      if (key === 'now') continue
      if (key === 'receipt') {
        if (value.receipt !== undefined) changes.receipt = value.receipt
        continue
      }
      const signature = (signatures[key] = JSON.stringify(value[key]))
      if (prior.state?.[key] !== signature) changes[key] = value[key]
    }
    const reset = !prior.state || prior.owner !== value.me.id
    prior.state = signatures
    prior.owner = value.me.id
    // Even when nothing changed, respond to a rejected command and sync the clock.
    if (reset) return socket.emit(name, value)
    socket.emit('update', changes)
  }
}
