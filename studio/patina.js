// Generate synthetic floor traffic from the same world data and route
// planner used by live walking. All geometric distances are metres.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { rooms, roomAt, tables, clear, route, distance, residents } from '../public/plan.js'
import { places } from '../public/life.js'

function gates(r) {
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].flatMap(([x, z]) => {
    const neighbor = roomAt(r.x + x * 24, r.z + z * 24)
    return neighbor ? [{ x: r.x + 12 * x, z: r.z + 12 * z }] : []
  })
}
// The click planner targets integer nodes. Pick a reachable standing place
// beside the seat, even for upholstery inside a large collision volume.
function landing(r, q) {
  let best = Infinity,
    candidate
  for (let i = -10; i <= 10; i++)
    for (let j = -10; j <= 10; j++) {
      const p = { x: r.x + i, z: r.z + j },
        d = distance(p, q)
      if (d < best && clear(p.x, p.z, true)) {
        best = d
        candidate = p
      }
    }
  if (!candidate) throw Error('No clear standing places in ' + r.id)
  return candidate
}
export function traffic(r) {
  const local = ({ x, z }) => [x - r.x, z - r.z]
  const doors = gates(r),
    games = tables.filter((t) => t.room === r.id)
  const seats = places.filter((p) => p.room === r.id)
  const guides = residents.filter((p) => roomAt(p.x, p.z) === r)
  const tracks = []
  function walk(from, to, weight, kind, radius = 0.001) {
    // Include the Reliquary in an unlocked house. A closed secret door in
    // one session need not erase old traffic marks at the threshold.
    const path = route(from, to, radius, true)
    if (!path.length) throw Error('Unreachable ' + kind + ' in ' + r.id)
    const points = [from, ...path].map(local)
    if (points.some(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) > 12.001))
      throw Error('Route crossed room boundary in ' + r.id)
    // Keep arrivals already in range, such as the Seal at the vault door.
    // They count for coverage and contribute no walking distance.
    tracks.push({ points, weight, kind })
  }
  const targets = seats.map((p) => {
    const s = p.kind === 'chair' ? 0.72 : p.kind === 'stool' ? 0.94 : -0.87
    return landing(r, { x: p.x + s * Math.sin(p.yaw), z: p.z + s * Math.cos(p.yaw) })
  })
  for (const a of doors) {
    for (const b of doors) if (a !== b) walk(a, b, 0.93, 'cross')
    for (const t of games) walk(a, t, t.id === 'seal' ? 1.3 : 0.76, 'table', t.radius + 1.54)
    for (const p of targets) walk(a, p, 0.17 + 0.22 * Math.exp(-distance(a, p) / 9), 'seat')
    for (const p of guides) walk(a, p, 0.29, 'guide', 1.75)
    if (r.id === 'promenade') {
      // Arrival, strolling beside the planted beds and circling both basins.
      const point = (x, z) => landing(r, { x: r.x + x, z: r.z + z })
      walk(a, point(0, 9), 2.8, 'garden')
      for (const side of [-1, 1]) {
        const loop = [
          [5, 8],
          [9, 8],
          [9, 0],
          [6, -4],
          [3, -1],
          [6, 3],
          [9, 0],
        ].map(([x, z]) => point(x * side, z))
        walk(a, loop[0], 0.55, 'garden')
        walk(a, loop[4], 0.71, 'garden')
        walk(a, loop[2], 0.29, 'garden')
        for (let i = 1; i < loop.length; i++) walk(loop[i - 1], loop[i], 0.31, 'garden')
      }
    }
  }
  // A less frequent trip to another table or back around a single table.
  for (const [index, p] of targets.entries()) {
    const t = games
      .filter((t) => t.id !== seats[index].table)
      .sort((a, b) => distance(a, p) - distance(b, p))[0]
    if (t) walk(p, t, 0.22, 'switch', t.radius + 1.54)
    else if (targets.length > 1) walk(p, targets[(index + 1) % targets.length], 0.16, 'switch')
  }
  const size = 160,
    mask = Buffer.alloc(size * size)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      mask[j * size + i] = clear(
        r.x + ((i + 0.5) * 24) / size - 12,
        r.z + ((j + 0.5) * 24) / size - 12,
        true,
      )
        ? 1
        : 0
    }
  return {
    id: r.id,
    origin: [r.x, r.z],
    tracks,
    doors: doors.map(local),
    seats: seats.map((p) => ({ kind: p.kind, p: local(p), yaw: p.yaw, scale: p.scale ?? 0.78 })),
    size,
    mask: mask.toString('base64'),
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] || 'public/materials/wear')
  mkdirSync(out, { recursive: true })
  const requested = process.argv.slice(3)
  const list = requested.length ? requested.map((id) => rooms.find((r) => r.id === id)) : rooms
  for (const r of list) {
    if (!r) throw Error('Unknown room')
    const data = traffic(r)
    const result = execFileSync(
      'python3',
      [fileURLToPath(new URL('./patina.py', import.meta.url)), out],
      {
        input: JSON.stringify(data),
        encoding: 'utf8',
        env: { ...process.env, OMP_NUM_THREADS: 1, OPENBLAS_NUM_THREADS: 1, MKL_NUM_THREADS: 1 },
      },
    )
    process.stdout.write(result)
  }
}
