// The portrait camera only uses positions the player could walk to.
// Sample the whole segment, including furniture and the sealed passage.
import { traversable, roomAt, level } from './plan.js'
export function viewpoints(origin, open = false) {
  const picks = []
  const r = roomAt(origin.x, origin.z)
  if (!r) return picks
  for (const eighth of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const yaw = origin.yaw + Math.PI + (eighth * Math.PI) / 4
    for (const radius of [1.72, 1.45, 1.2, 1]) {
      const p = {
        x: origin.x - Math.sin(yaw) * radius,
        z: origin.z - Math.cos(yaw) * radius,
        yaw,
        radius,
      }
      if (
        roomAt(p.x, p.z) === r &&
        Math.abs(level(origin.x, origin.z) - level(p.x, p.z)) < 0.33 &&
        traversable(origin, p, open)
      ) {
        picks.push(p)
        break
      }
    }
  }
  return picks
}
