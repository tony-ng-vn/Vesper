import { placeById } from './life.js'

// Spread simultaneous arrivals across nine seconds. Keep at least thirteen
// seconds for handover before the configured 60 second function deadline.
export function renewalDelay(random = Math.random) {
  return 38000 + Math.floor(random() * 9000)
}

// The transport can open before the first authoritative guest state. A
// refused send must leave the last position eligible for the next frame.
export function syncPosition(previous, { x, z, yaw }, send) {
  const signature = [x, z, yaw].join()
  if (signature !== previous && send('move', { x, z, yaw })) return signature
  return previous
}

// A chair belongs to a live connection, never to a profile. Request the
// previous seat once, only for the same ongoing human or practice game.
export function seatRecovery() {
  let stood = false
  return {
    note(verb) {
      if (verb === 'rise') stood = true
      if (verb === 'sit') stood = false
    },
    request(before, next, enabled) {
      const previous = before?.match
      const match = next?.match
      const chair = placeById(before?.me?.rest)
      if (
        stood ||
        !enabled ||
        !chair?.table ||
        !previous?.key ||
        previous.over ||
        match?.key !== previous.key ||
        match.seat !== previous.seat ||
        match.id !== previous.id ||
        match.id !== chair.table ||
        match.over ||
        next.season ||
        next.me.id !== before.me.id ||
        next.me.rest
      )
        return null
      // The server grants the requested seat only if free. Automatic
      // substitution is confined to this table and this live match key.
      return { key: match.key, id: chair.id, auto: true }
    },
  }
}
