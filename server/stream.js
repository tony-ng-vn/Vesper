import { wire } from '../public/stream.js'

// A reconnect can remove an owner from the middle and add them back at
// the tail in one broadcast. Preserve each run of unchanged IDs between
// edits. Emit edits left to right, with indices in the new order.
function roster(before, after) {
  if (!before) return null
  const changes = []
  let old = 0,
    start = 0,
    indices
  for (let i = 0; i < after.length; i++) {
    const b = after[i]
    if (!indices && b.id !== before[old]?.id) {
      indices = new Map()
      for (let k = old; k < before.length; k++) indices.set(before[k].id, k)
    }
    const k = indices ? indices.get(b.id) : i
    if (k === undefined || k < old) continue
    if (k !== old || start !== i) changes.push([start, k - old, after.slice(start, i)])
    const a = before[k]
    old = k + 1
    start = i + 1
    const moved = a.x !== b.x || a.z !== b.z || a.yaw !== b.yaw
    const motion = a.motion !== b.motion && JSON.stringify(a.motion) !== JSON.stringify(b.motion)
    if (
      a.name !== b.name ||
      a.color !== b.color ||
      a.playing !== b.playing ||
      a.busy !== b.busy ||
      a.rest !== b.rest ||
      a.holding !== b.holding ||
      motion
    ) {
      const patch = {}
      for (const key in b) if (key === 'motion' ? motion : a[key] !== b[key]) patch[key] = b[key]
      changes.push([i, patch])
    } else if (moved) changes.push([i, b.x, b.z, b.yaw])
  }
  if (!start && (after.length || before.length)) return null
  if (old !== before.length || start !== after.length)
    changes.push([start, before.length - old, after.slice(start)])
  return changes
}

// Tournament membership, public standings, and private notes often
// outlive dozens of changing clocks. Diff the projected sheet per guest.
// Never retain the mutable arrays behind a previous projection.
function changedBoard(board, prior, changes) {
  const saved = {}
  const delta = {}
  let changed = false
  for (const key of Object.keys(board)) {
    if (board[key] === undefined) continue
    const value = JSON.stringify(board[key])
    saved[key] = value
    if (prior?.[key] !== value) {
      changed = true
      delta[key] = board[key]
    }
  }
  // Start with an intact board. Replacing it also removes obsolete fields
  // (for example the last duel's pair) without leaving stale UI state.
  if (!prior || prior.key !== saved.key || Object.keys(prior).some((k) => !Object.hasOwn(saved, k)))
    changes.season = board
  else if (changed) changes.board = delta
  return saved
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
      if (key === 'season' && value.season) {
        const previous = prior.state?.season
        signatures.season = changedBoard(
          value.season,
          typeof previous === 'object' ? previous : null,
          changes,
        )
        continue
      }
      if (key === 'receipt') {
        // Receipts are opaque immutable strings. Preserve nonce rotation
        // and avoid resending a large identical token on a clock update.
        if (value.receipt !== prior.state?.receipt) changes.receipt = value.receipt
        signatures.receipt = value.receipt
        continue
      }
      const signature = (signatures[key] = JSON.stringify(value[key]))
      if (prior.state?.[key] !== signature) changes[key] = value[key]
    }
    const reset =
      !prior.state ||
      prior.owner !== value.me.id ||
      (prior.state.receipt !== undefined && value.receipt === undefined)
    prior.state = signatures
    prior.owner = value.me.id
    // Even when nothing changed, respond to a rejected command and sync the clock.
    if (reset) return socket.emit(name, value)
    socket.emit('update', changes)
  }
}
