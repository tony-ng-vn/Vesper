// Furniture and refreshments belong to the current connection. The guest's
// walking coordinates, match and archive never depend on a visual pose.
import { places, placeById, seatsAt, gestures, refreshments } from '../public/life.js'
import { distance, roomAt, sight } from '../public/plan.js'

const gesturesById = new Set(gestures.map(({ id }) => id))
const menu = new Set(refreshments.map(({ id }) => id))
const seats = new Set(['chair', 'sofa', 'stool', 'bed'])
const services = places.filter((p) => p.kind === 'service')
const verbs = new Set(['sit', 'rise', 'gesture', 'serve', 'sip', 'returnCup'])
const motionDuration = 2400

function nearby(p, place, radius) {
  const room = roomAt(p.x, p.z)
  return room?.id === place.room && distance(p, place) <= radius && sight(p, place, room)
}

// PostgreSQL reconstructs this facade for every locked batch. Use the shared
// state passed by network.js for both occupancy and cooldowns. A process-local
// reservation map would allow workers to grant the same seat twice.
export function sharedLife(entries, sockets) {
  function view(id) {
    const state = entries[id]
    const motion = state?.motion
    return {
      rest: state?.rest ?? null,
      motion: motion && motion.at + motionDuration > Date.now() ? { ...motion } : null,
      holding: state?.holding ?? null,
    }
  }
  function rise(id) {
    const state = entries[id]
    if (!state?.rest) return false
    delete state.rest
    delete state.anchor
    return true
  }
  function walk(id, position) {
    const anchor = entries[id]?.anchor
    // The threshold is relative to the original standing point. A series of
    // tiny movement packets must not carry an occupied seat across the house.
    return anchor && distance(anchor, position) > 0.3 + 1e-9 && rise(id)
  }
  function changeTable(id, game) {
    const seat = entries[id]?.rest
    if (seat && placeById(seat)?.table !== game) rise(id)
  }
  function act(p, d, game) {
    const now = Date.now(),
      state = (entries[p.id] ??= {})
    function reject(text) {
      if (state.warnAfter > now) return false
      state.warnAfter = now + 700
      return text
    }
    switch (d.verb) {
      case 'sit': {
        const seat = typeof d.id === 'string' ? placeById(d.id) : undefined
        if (!seat || !seats.has(seat.kind)) return false
        if (state.rest === seat.id || state.sitAfter > now) return false
        if (seat.room === 'vault' && !p.open) return reject('Open the Reliquary first.')
        const atTable = seat.table && seat.table === game
        if (!atTable && !nearby(p, seat, 6)) return reject('Walk closer to take this seat.')
        const occupied = new Set()
        for (const owner of sockets.keys())
          if (owner !== p.id && entries[owner]?.rest) occupied.add(entries[owner].rest)
        let target = seat
        if (occupied.has(seat.id)) {
          // Two arrivals can see the same free chair before either command
          // commits. Only automatic arrivals can be moved across the table.
          if (d.auto !== true || !seat.table || (game && !atTable))
            return reject('Someone else is sitting here. Try another seat.')
          target = seatsAt(seat.table)
            .filter((other) => !occupied.has(other.id) && (atTable || nearby(p, other, 6)))
            .sort((a, b) => distance(b, seat) - distance(a, seat))[0]
          if (!target) return reject('No free chair in reach. You can still play.')
          if (target.id === state.rest) return false
        }
        state.rest = target.id
        state.anchor = { x: p.x, z: p.z }
        state.sitAfter = now + 500
        return true
      }
      case 'rise':
        return rise(p.id)
      case 'gesture': {
        if (!gesturesById.has(d.id) || state.gestureAfter > now) return false
        if (d.id === 'toast' && (!state.holding || state.holding === 'cake'))
          return reject('Pick up a drink to raise a glass.')
        state.motion = { id: d.id, at: now }
        state.gestureAfter = now + 800
        return true
      }
      case 'serve': {
        if (!menu.has(d.id)) return false
        if (state.holding) return reject('Finish or return what you are holding first.')
        if (state.serveAfter > now) return reject('One moment. Try ordering again in a second.')
        if (d.tray !== undefined) {
          // Bind supper to the current reservation. A delayed click after
          // standing or switching chairs must not deliver an unattended tray.
          const place = placeById(state.rest)
          if (
            !place ||
            place.kind !== 'stool' ||
            place.room !== 'kitchen' ||
            place.id !== d.tray ||
            !nearby(p, place, 6)
          )
            return reject('Take a dining chair to order supper.')
        } else if (!services.some((place) => nearby(p, place, 5)))
          return reject('Walk closer to the counter.')
        state.holding = d.id
        state.serveAfter = now + 1200
        if (state.motion?.item) delete state.motion
        return true
      }
      case 'sip': {
        const item = state.holding
        if (!item) return false
        state.motion = { id: item === 'cake' ? 'eat' : 'sip', at: now, item }
        state.gestureAfter = now + 800
        delete state.holding
        return true
      }
      case 'returnCup': {
        if (!state.holding) return false
        if (state.motion?.id === 'toast') delete state.motion
        delete state.holding
        return true
      }
      default:
        return false
    }
  }
  function expire(now) {
    const done = []
    for (const [id, state] of Object.entries(entries)) {
      if (state.motion && state.motion.at + motionDuration <= now) {
        delete state.motion
        done.push(id)
      }
    }
    return done
  }
  return {
    view,
    rise,
    walk,
    changeTable,
    act,
    expire,
    handles: (verb) => verbs.has(verb),
    leave(id) {
      delete entries[id]
    },
  }
}
