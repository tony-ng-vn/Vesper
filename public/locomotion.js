import { distance, slide, traversable } from './plan.js'

// Displacement in CSS pixels from the stick's centre. A small dead zone
// lets a thumb rest on the control, then speed rises to a full walk.
export function stickInput(x, y) {
  const length = Math.hypot(x, y)
  if (!Number.isFinite(length) || length <= 7) return { right: 0, forward: 0 }
  const scale = Math.min(1, (length - 7) / 27) / length
  return { right: x * scale, forward: -y * scale }
}

export function strideGoal(me, keys, stick, dt, open) {
  const forward = +keys.has('KeyW') - keys.has('KeyS') + stick.forward
  const right = +keys.has('KeyD') - keys.has('KeyA') + stick.right
  if (!forward && !right) return
  const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8 : 4.68
  const travel = (speed * dt) / Math.max(1, Math.hypot(forward, right))
  const c = Math.cos(me.yaw),
    s = Math.sin(me.yaw)
  return slide(me, (right * c - forward * s) * travel, (-forward * c - right * s) * travel, open)
}

// Never consume a waypoint, rotate to a target, or report arrival if the
// next stride has become invalid since the route was found.
export function followPath(me, path, target, elapsed, open) {
  const p = path[0],
    distanceLeft = distance(me, p)
  // Catch up only on a straight, visible stretch. Corners and the camera
  // keep their original limit and a frame never skips a waypoint.
  const dt = Math.min(elapsed, 0.16)
  const ahead =
    elapsed > dt &&
    (me.x - p.x) * Math.sin(me.yaw) + (me.z - p.z) * Math.cos(me.yaw) > distanceLeft * 0.86
  const stride = 8.8 * (ahead ? elapsed : dt)
  const reaches = distanceLeft <= stride
  const part = reaches ? 1 : stride / distanceLeft
  const next = reaches
    ? p
    : {
        x: me.x + (p.x - me.x) * part,
        z: me.z + (p.z - me.z) * part,
      }
  if (!traversable(me, next, open)) return false
  const final = path.length === 1 && target.radius
  const facing = final ? target : p
  const angle = Math.atan2(me.x - facing.x, me.z - facing.z) - me.yaw
  if (distanceLeft || final)
    me.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 7))
  const down = final ? -0.226 * Math.max(0, 1 - distanceLeft / 5) : 0
  me.pitch += (down - me.pitch) * (1 - Math.exp(-dt * 5))
  me.x = next.x
  me.z = next.z
  if (reaches) {
    path.shift()
    if (final) {
      me.yaw = Math.atan2(p.x - target.x, p.z - target.z)
      me.pitch = -0.226
    }
  }
  return true
}

// Keep a standing eye line until the chair back is behind us. Reverse
// the same curve on rising, including when a movement key starts it.
export function seatBlend(seat, elapsed, sitting) {
  const t = sitting ? elapsed : 1 - elapsed
  const delay = seat.table ? 0.37 : 0
  const smooth = (x) => x * x * (3 - 2 * x)
  const across = smooth(Math.min(1, t / (1 - delay)))
  const lower = smooth(Math.max(0, (t - delay) / (1 - delay)))
  return {
    horizontal: sitting ? across : 1 - across,
    vertical: sitting ? lower : 1 - lower,
    lift: (seat.table === 'crown' ? 0.14 : 0.09) * Math.sin(Math.PI * smooth(t)),
  }
}
