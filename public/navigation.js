// One source of walking, route progress and seat state. Switching renderers
// must not discard a pending arrival or move a seated guest onto the table.
import { stickInput, strideGoal, followPath } from './locomotion.js'
import { distance, roomAt, sight, traversable, route } from './plan.js'
import { placeById } from './life.js'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const me = { x: 0, z: 7.32, yaw: 0, pitch: 0.039 },
  keys = new Set()
let stick = { right: 0, forward: 0 }
export function steer(x, y) {
  stick = stickInput(x, y)
}
let path = [],
  target,
  then,
  following = false,
  direct = false,
  sensitivity = 1,
  events = {}
export function bindNavigation(callbacks) {
  events = callbacks
}
export function configure(settings) {
  direct = settings.travel === 'direct'
  sensitivity = { slow: 0.63, fast: 1.53 }[settings.sensitivity] || 1
}

export let resting = null
export function seated() {
  return resting
}
export function setSeat(id) {
  const next = placeById(id) || null
  if (resting === next) return
  if (next && next.room !== roomAt(me.x, me.z)?.id) return
  const old = resting
  resting = next
  if (next) stop()
  const yaw = next?.yaw ?? me.yaw,
    pitch = next?.table ? -0.216 : 0
  events.seat?.(next || old)
  me.yaw = yaw
  me.pitch = pitch
  if (old && !next) me.pitch = 0
}
function leaveSeat() {
  if (!resting) return
  setSeat(null)
  events.rise?.()
}
export const look = (dx, dy) => {
  me.yaw -= dx * 0.004 * sensitivity
  me.pitch = clamp(me.pitch - dy * 0.0033 * sensitivity, -1.27, 1.22)
}
export function stop() {
  path = []
  following = false
  keys.clear()
  steer(0, 0)
  then = null
  target = null
}
export const tableReach = (t) => t.radius + (t.id === 'crown' ? 5.44 : 3.7)
export function walk(o, callback, open = false, { takeSeat = false } = {}) {
  leaveSeat()
  stop()
  path = route(me, o, o.radius ? o.radius + 1.54 : 1.75, open)
  if (!path.length) return false
  target = o
  then = callback
  const here = roomAt(me.x, me.z)
  // Skip only a short, straight approach. A detour around a partition
  // still needs a walk. arrive() rechecks the entire swept path.
  if (
    direct ||
    (takeSeat &&
      path.length === 1 &&
      here.id === o.room &&
      distance(me, o) < tableReach(o) &&
      sight(me, o, here))
  )
    return arrive(open)
  prepareNext(here)
  events.prepare?.(roomAt(o.x, o.z))
  return true
}
// Use only the final standing point of an existing path. Never accept a
// coordinate from the journal or bypass a closed door or a new obstruction.
export function arrive(open = false) {
  if (!target || !path.length) return false
  let last = me
  for (const next of path) {
    if (!traversable(last, next, open)) return false
    last = next
  }
  const cb = then,
    dest = target
  const yaw = dest.radius ? Math.atan2(last.x - dest.x, last.z - dest.z) : 0
  placeMe(last.x, last.z, yaw)
  if (dest.radius) me.pitch = -0.226
  if (cb) queueMicrotask(cb)
  return true
}
export const walkingTo = () => target
export function placeMe(x, z, yaw = 0) {
  leaveSeat()
  const destination = roomAt(x, z)
  events.relocate?.(destination)
  stop()
  events.prepare?.(destination)
  Object.assign(me, { x, z, yaw, pitch: 0 })
}

// A reconnect normally keeps the local walking route. If the server issued
// a different guest, the old chair and destination cannot follow them.
export function replaceWalker(previous, next) {
  if (!previous || previous.id === next.id) return
  setSeat(null)
  placeMe(next.x, next.z, next.yaw)
}

function prepareNext(room) {
  if (!events.prepare) return
  const next = path.find((p) => roomAt(p.x, p.z) !== room)
  if (next) events.prepare(roomAt(next.x, next.z))
}

export function advance(elapsed, free, open) {
  // A slow renderer may owe the guide more time than it is safe to give
  // manual input. Don't charge a new walk for a frame spent inside a menu.
  const dt = Math.min(0.16, Math.max(0, elapsed))
  if (!free) following = false
  if (free && !target) {
    const turn = +keys.has('KeyR') - keys.has('KeyQ')
    const tilt = +keys.has('PageDown') - keys.has('PageUp')
    if (turn || tilt) look(turn * dt * 380, tilt * dt * 290)
  }
  const priorX = me.x,
    priorZ = me.z
  const input = free && strideGoal(me, keys, stick, dt, open)
  if (input) {
    leaveSeat()
    path = []
    target = then = null
    me.x = input.x
    me.z = input.z
  } else if (free && path.length) {
    const travel = following ? Math.min(0.4, Math.max(0, elapsed)) : dt
    following = true
    if (!followPath(me, path, target, travel, open)) stop()
    else if (!path.length) {
      const cb = then
      target = then = null
      if (cb) queueMicrotask(cb)
    }
  }
  if (resting) {
    const turn = me.yaw - resting.yaw
    me.yaw = resting.yaw + clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -1.73, 1.73)
  }
  if (path.length && events.prepare) {
    const room = roomAt(me.x, me.z)
    if (roomAt(priorX, priorZ) !== room) prepareNext(room)
  }
  return Math.hypot(me.x - priorX, me.z - priorZ)
}
