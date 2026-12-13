import { wire } from '../public/stream.js'
import { memoryPairs } from '../public/scoring.js'
const pairs = JSON.stringify(memoryPairs())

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

// Only inspect the dealer's projected view. Keep immutable signatures
// per socket because a hand or a private note can change in place.
function difference(value, previous, season = false) {
  const saved = {}
  const delta = {}
  let changed = false
  for (const key of Object.keys(value)) {
    const field = value[key]
    if (field === undefined) continue
    const last = previous?.[key]
    // The last result often spans a page. Replacing a private envelope
    // must not resend it, or let a removed field survive a new draw.
    if (season && key === 'sheet' && field) {
      const next = difference(field, typeof last === 'object' ? last : null)
      saved.sheet = next.saved
      if (next.full) delta.sheet = field
      else if (next.delta) delta.envelope = next.delta
      else continue
    } else if (season && key === 'tables') {
      // Indexes are scoped to a single board. Full rows replace the old
      // ones, even if a draw or a disconnect changed all their contents.
      const rows = (saved.tables = [])
      const edits = []
      for (let i = 0; i < field.length; i++) {
        const row = field[i]
        const sig = JSON.stringify(row)
        rows.push(sig)
        if (last?.[i] !== sig) edits.push([i, row])
      }
      if (last?.length !== field.length) delta.tables = field
      else if (!edits.length) continue
      else if (edits.length === field.length) delta.tables = field
      else delta.rows = edits
    } else {
      const sig = (saved[key] = JSON.stringify(field))
      if (sig === last) continue
      if (season && (key === 'ready' || key === 'waiting' || key === 'online') && field.length) {
        // Resolve these references against this update's member list.
        delta[key] = field.map((id) => {
          const at = value.members.findIndex((m) => m.id === id)
          return at < 0 ? id : at
        })
      } else delta[key] = field
    }
    changed = true
  }
  const full =
    !previous ||
    previous.key !== saved.key ||
    Object.keys(previous).some((k) => !Object.hasOwn(saved, k))
  return { saved, full, delta: changed ? delta : null }
}

// Track private snapshots per connection. A durable queue can capture
// deltas early, then release only after commit. Keep signatures because
// a player's ledger, hands, alliances and history may change in place.
export function createDelivery() {
  const sent = new WeakMap()
  let lastRoster
  return function deliver(socket, name, value) {
    const version = socket.handshake.auth?.wire
    if (version !== wire && version !== 6) return socket.emit(name, value)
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

      if ((key === 'season' || key === 'match' || key === 'me') && value[key]) {
        const previous = prior.state?.[key]
        const next = difference(
          value[key],
          typeof previous === 'object' ? previous : null,
          key === 'season',
        )
        signatures[key] = next.saved
        if (next.full) changes[key] = value[key]
        else if (next.delta)
          changes[key === 'season' ? 'board' : key === 'match' ? 'deal' : 'profile'] = next.delta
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
    // Only encode the fixed 15 choices after the private turn. An older
    // client, a reconnect or a changed set of legal pairs gets every label.
    if (
      version === wire &&
      changes.deal?.actions &&
      value.match.id === 'memory' &&
      signatures.match.actions === pairs
    )
      changes.deal.actions = 'pairs'
    socket.emit('update', changes)
  }
}
