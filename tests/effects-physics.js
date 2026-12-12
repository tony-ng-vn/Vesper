// Wind-up models in a toy arena, in tabletop units. Both render paths use
// these same fixed-step trajectories, seed and active object counts.
export const step = 1 / 120,
  pitch = 5.25,
  pieces = 8,
  motes = 24
const mounts = [
  [0, 0.48, 0, 0.69, 0.145, 1.42, 0.46],
  [0, 0.934, -0.094, 0.674, 0.307, 0.737, 0.39],
  [0, 0.724, 1.038, 0.694, 0.097, 0.386, 0.26],
  [0, 0.724, -1.133, 0.694, 0.097, 0.292, 0.26],
  ...[-1, 1].flatMap((side) =>
    [-1, 1].map((end) => [0.793 * side, 0.313, 0.935 * end, 0.125, 0.313, 0.313, 0.285]),
  ),
]
export function arena(count) {
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new Error('Invalid toy count')
  const columns = Math.ceil(count / Math.max(1, Math.round(Math.sqrt(count / 1.56)))),
    rows = Math.ceil(count / columns)
  const total = count * pieces,
    sparks = count * motes,
    width = columns * pitch,
    depth = rows * pitch
  const bodies = new Float32Array(total * 8),
    motion = new Float32Array(total * 6)
  const points = new Float32Array(sparks * 3),
    flight = new Float32Array(sparks * 3)
  const charge = new Float32Array(sparks)
  // Cell side is larger than twice the biggest contact core. A 3x3
  // neighbourhood therefore includes every potential pair once.
  const stride = Math.ceil(width) + 4
  const heads = new Int32Array(stride * (Math.ceil(depth) + 4)),
    next = new Int32Array(total)
  let seed, elapsed, contacts, grounded
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function reset() {
    seed = 0x5eadead
    elapsed = contacts = grounded = 0
    for (let id = 0; id < count; id++) {
      const x = ((id % columns) - (columns - 1) * 0.5) * pitch,
        z = (Math.floor(id / columns) - (rows - 1) * 0.5) * pitch
      for (let k = 0; k < pieces; k++) {
        const a = k * count + id,
          p = a * 8,
          v = a * 6,
          part = mounts[k]
        bodies[p] = x + part[0]
        bodies[p + 1] = part[1]
        bodies[p + 2] = z + part[2]
        bodies[p + 3] = id
        bodies[p + 4] = bodies[p + 5] = bodies[p + 6] = 0
        bodies[p + 7] = 1
        const speed = k === 0 ? 0.48 : k === 1 ? 1.86 : k < 4 ? 2.28 : 2.5
        motion[v] = (Math.sign(part[0]) * 0.79 + (rnd() - 0.5) * 0.82) * speed
        motion[v + 1] = k === 0 ? 0.7 + rnd() : k === 1 ? 5.5 + rnd() * 1.08 : 2.6 + rnd() * 2.07
        motion[v + 2] = (Math.sign(part[2]) * 0.66 + (rnd() - 0.5) * 0.64) * speed
        const spin = k === 0 ? 1.45 : 13
        for (let axis = 3; axis < 6; axis++) motion[v + axis] = (rnd() - 0.5) * spin
      }
      for (let i = id * motes; i < (id + 1) * motes; i++) {
        const a = i * 3,
          angle = rnd() * Math.PI * 2,
          speed = 1.5 + rnd() * 3.1
        charge[i] = rnd()
        points[a] = x + Math.sin(angle) * 0.37
        points[a + 1] = 0.73 + rnd() * 0.14
        points[a + 2] = z + Math.cos(angle) * 0.53
        flight[a] = Math.sin(angle) * speed
        flight[a + 1] = 2.4 + rnd() * 4.8
        flight[a + 2] = Math.cos(angle) * speed
      }
    }
  }
  function advance() {
    elapsed++
    heads.fill(-1)
    for (let i = 0; i < total; i++) {
      const p = i * 8,
        v = i * 6,
        k = Math.floor(i / count),
        part = mounts[k]
      motion[v + 1] -= 12.6 * step
      for (let j = 0; j < 3; j++) bodies[p + j] += motion[v + j] * step
      const x = bodies[p + 4],
        y = bodies[p + 5],
        z = bodies[p + 6],
        w = bodies[p + 7]
      const a = motion[v + 3] * step * 0.5,
        b = motion[v + 4] * step * 0.5,
        c = motion[v + 5] * step * 0.5
      const nx = x + a * w + b * z - c * y,
        ny = y + b * w + c * x - a * z,
        nz = z + c * w + a * y - b * x,
        nw = w - a * x - b * y - c * z
      const norm = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw)
      bodies[p + 4] = nx * norm
      bodies[p + 5] = ny * norm
      bodies[p + 6] = nz * norm
      bodies[p + 7] = nw * norm
      const cell =
        Math.floor(bodies[p] + width * 0.5) + 2 + (Math.floor(bodies[p + 2] + depth * 0.5) + 2) * stride
      for (let row = -1; row <= 1; row++)
        for (let dc = -1; dc <= 1; dc++) {
          for (let j = heads[cell + row * stride + dc]; j >= 0; j = next[j]) {
            const q = j * 8,
              u = j * 6
            const dx = bodies[p] - bodies[q],
              dy = bodies[p + 1] - bodies[q + 1],
              dz = bodies[p + 2] - bodies[q + 2]
            const d2 = dx * dx + dy * dy + dz * dz,
              r = part[6] + mounts[Math.floor(j / count)][6]
            if (d2 >= r * r || d2 < 1e-9) continue
            const d = Math.sqrt(d2)
            const correction = ((r - d) * 0.5) / d
            const speed =
              dx * (motion[v] - motion[u]) +
              dy * (motion[v + 1] - motion[u + 1]) +
              dz * (motion[v + 2] - motion[u + 2])
            const impulse = Math.max(0, (-0.68 * speed) / d2)
            bodies[p] += correction * dx
            bodies[q] -= correction * dx
            bodies[p + 1] += correction * dy
            bodies[q + 1] -= correction * dy
            bodies[p + 2] += correction * dz
            bodies[q + 2] -= correction * dz
            motion[v] += impulse * dx
            motion[u] -= impulse * dx
            motion[v + 1] += impulse * dy
            motion[u + 1] -= impulse * dy
            motion[v + 2] += impulse * dz
            motion[u + 2] -= impulse * dz
            contacts++
          }
        }
      next[i] = heads[cell]
      heads[cell] = i
    }
    for (let i = 0; i < total; i++) {
      const p = i * 8,
        v = i * 6,
        k = Math.floor(i / count),
        part = mounts[k]
      const x = bodies[p + 4],
        y = bodies[p + 5],
        z = bodies[p + 6],
        w = bodies[p + 7]
      // Support of an oriented box or wheel along the table normal.
      const a = Math.abs(2 * (x * y + z * w)),
        b = Math.abs(1 - 2 * (x * x + z * z)),
        c = Math.abs(2 * (y * z - x * w))
      const floor =
        part[3] * a + (k >= 4 ? part[4] * Math.sqrt(b * b + c * c) : part[4] * b + part[5] * c)
      if (bodies[p + 1] < floor) {
        bodies[p + 1] = floor
        if (motion[v + 1] < 0) motion[v + 1] = motion[v + 1] < -0.56 ? -motion[v + 1] * 0.37 : 0
        motion[v] *= 0.92
        motion[v + 2] *= 0.92
        motion[v + 3] *= 0.84
        motion[v + 4] *= 0.84
        motion[v + 5] *= 0.84
        grounded++
      }
      for (let d = 0; d < 3; d += 2) {
        const edge = (d ? depth : width) * 0.5 - 0.39
        if (Math.abs(bodies[p + d]) > edge) {
          bodies[p + d] = Math.sign(bodies[p + d]) * edge
          motion[v + d] *= -0.47
        }
      }
    }
    for (let p = 0; p < points.length; p += 3) {
      flight[p + 1] -= 13 * step
      points[p] += flight[p] * step
      points[p + 1] += flight[p + 1] * step
      points[p + 2] += flight[p + 2] * step
      if (points[p + 1] < 0.05) {
        points[p + 1] = 0.05
        flight[p + 1] *= -0.31
        flight[p] *= 0.84
        flight[p + 2] *= 0.84
      }
    }
  }
  function snapshot() {
    let hash = 2166136261
    for (const block of [bodies, points])
      for (const value of new Uint32Array(block.buffer)) hash = Math.imul(hash ^ value, 16777619)
    return { tick: elapsed, hash: (hash >>> 0).toString(16), contacts, grounded }
  }
  reset()
  return {
    advance,
    reset,
    snapshot,
    count,
    total,
    sparks,
    columns,
    rows,
    width,
    depth,
    bodies,
    points,
    charge,
    get time() {
      return elapsed * step
    },
    bytes: [bodies, motion, points, flight, charge, heads, next].reduce(
      (sum, v) => sum + v.byteLength,
      0,
    ),
  }
}
