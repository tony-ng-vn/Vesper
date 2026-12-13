// Rooms share a 24 m structural grid. Exits and navigation derive from adjacency.
export const rooms = [
  ['arena', 'Grand Arena', 0, 0, 'I', 'arena', ['crown', 'mill', 'orbit']],
  ['library', 'The Library', -1, 0, 'II', 'library', ['tour', 'cipher', 'word']],
  ['home', 'Living Quarters', 1, 0, 'III', 'home', ['pairs', 'dice', 'small']],
  ['dorm', 'Bedchambers', 2, 0, 'IV', 'dorm', ['mirror', 'recall']],
  ['kitchen', 'The Refectory', 2, 1, 'V', 'kitchen', ['sow', 'tower']],
  ['council', 'Private Council', 1, 1, 'VI', 'council', ['pact', 'veil', 'claim']],
  ['cards', 'Card Salon', 0, 1, 'VII', 'cards', ['river', 'draw', 'twenty', 'memory', 'stairs']],
  ['bids', 'Exchange', -1, 1, 'VIII', 'bids', ['bid', 'stock']],
  ['garden', 'Mosaic Hall', -1, -1, 'IX', 'garden', ['garden', 'walls', 'stack', 'trail']],
  ['prison', 'Prison Wing', 0, -1, 'X', 'prison', ['blind', 'lock', 'weights']],
  ['death', 'Death Room', 1, -1, 'XI', 'death', ['five', 'doubt', 'pyramid']],
  ['workshop', 'The Annex', -1, -2, 'XII', 'workshop', ['race', 'maze', 'risk']],
  ['tunnel', 'Undercroft', 0, -2, 'XIII', 'tunnel', ['seal', 'path']],
  ['exile', 'Exile', 1, -2, 'XIV', 'exile', ['magic', 'rect', 'flags']],
  ['vault', 'The Reliquary', 0, -3, 'XV', 'vault', ['eclipse']],
  ['scribe', 'Scriptorium', 2, -1, 'XVI', 'scribe', ['order', 'formula', 'oracle', 'seven']],
  ['sky', 'Observatory', 2, -2, 'XVII', 'sky', ['bound', 'route', 'fence', 'constellation']],
  ['orangery', 'The Orangery', 0, 2, 'XVIII', 'wing', ['scale', 'sum', 'difference', 'relay']],
  ['horology', 'Clock Court', -1, 2, 'XIX', 'wing', ['bells', 'goats', 'hunt', 'cube']],
  ['mint', 'The Mint', 1, 2, 'XX', 'wing', ['gems', 'cubes', 'bingo', 'ledger']],
  ['promenade', 'South Gardens', 0, 3, 'XXI', 'wing', []],
].map(([id, name, u, v, roman, style, games]) => ({
  id,
  name,
  u,
  v,
  roman,
  style,
  games,
  x: u * 24,
  z: v * 24,
}))
export const roomAt = (x, z) =>
  rooms.find((r) => r.u === Math.round(x / 24) && r.v === Math.round(z / 24))
export const room = (id) => rooms.find((r) => r.id === id)
export const tables = rooms.flatMap((r) =>
  r.games.map((id, i) => {
    let seats =
      r.id === 'arena'
        ? [
            [0, 0, 2.34],
            [-7, -4, 1.55],
            [7, -4, 1.55],
          ]
        : r.id === 'death'
          ? [
              [0, 0, 2.06],
              [-6, -6],
              [6, -6],
            ]
          : r.id === 'home'
            ? [
                [-6, -6],
                [6, -6],
                [6, 6],
              ]
            : r.id === 'tunnel'
              ? [
                  [0, -9],
                  [-5, 3],
                ]
              : r.id === 'dorm' || r.id === 'kitchen'
                ? [
                    [-5, 1],
                    [5, 1],
                  ]
                : r.games.length === 1
                  ? [[0, 0, 2]]
                  : [
                      [-5.5, 5.5],
                      [5.5, 5.5],
                      [-5.5, -5.5],
                      [5.5, -5.5],
                      [0, 0],
                    ]
    let [x, z, radius = 1.55] = seats[i]
    return { id, x: x + r.x, z: z + r.z, radius, room: r.id }
  }),
)
// Build one seat registry for the rig, seat selection, geometry and collision.
function chairs(t) {
  if (t.id === 'seal') return []
  const hero = t.id === 'crown'
  const seats = [],
    n = hero ? 8 : 4,
    scale = hero ? 1.06 : 0.86
  for (let i = 0; i < n; i++) {
    if (hero && (i === 0 || i === 7)) continue
    const yaw = ((i + 0.5) * Math.PI * 2) / n
    const offset = t.radius + 0.39
    seats.push({
      id: t.id + '-' + i,
      kind: 'chair',
      room: t.room,
      table: t.id,
      label: 'Chair ' + (seats.length + 1),
      scale,
      yaw,
      x: t.x + Math.sin(yaw) * offset,
      z: t.z + Math.cos(yaw) * offset,
      height: scale * 0.698,
    })
  }
  return seats
}
const gameSeats = new Map(tables.map((t) => [t.id, chairs(t)]))
export function seatsAt(id) {
  return gameSeats.get(id) || []
}
export const table = (id) => tables.find((t) => t.id === id)
// The chair can face sideways from a standing guest's point of view.
// Use the same direction when dismissing the match and reloading its save.
export function standingYaw(position, id) {
  const spot = table(id)
  if (
    spot &&
    roomAt(position.x, position.z)?.id === spot.room &&
    distance(spot, position) < spot.radius + 4.5
  )
    return Math.atan2(position.x - spot.x, position.z - spot.z)
}
// Direct invitations and tournament transfers need an actual standing
// point. The long dining bench and the Council walls both narrow the aisle.
// The caller still has to authorize arrival in a locked room.
export function tableArrival(id, from) {
  const t = table(id)
  if (!t) return
  // Keep the guest's chosen approach only if the intended table is in
  // reach. An invitation can come from the far side of the same room.
  if (from && clear(from.x, from.z, true)) {
    const r = roomAt(from.x, from.z)
    if (r.id === t.room && distance(from, t) <= t.radius + 3.3 && sight(from, t, r)) return
  }
  for (const yaw of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    for (const margin of [1.35, 0.94, 0.75]) {
      const x = t.x + Math.sin(yaw) * (t.radius + margin)
      const z = t.z + Math.cos(yaw) * (t.radius + margin)
      const r = roomAt(x, z)
      if (r?.id === t.room && clear(x, z, true) && sight({ x, z }, t, r)) return { x, z, yaw }
    }
  }
}
// Seasons are places in the fiction. A survival tournament is a separate
// run, and can visit games from more than one of these chapters.
export const chapters = ['The Invitation', 'The Council', 'The Reliquary']
export function seasonTitle(config) {
  return config?.edition ? 'The Twelve · ' + ['I', 'II', 'III'][config.edition - 1] : 'Survival'
}
export const stageName = (s, short = false) =>
  ({
    heat: 'Day ' + Number(s.day),
    playin: 'Play-in',
    playoff: 'Play-off',
    semi: 'Semi-final',
    final: (short ? 'Final ' : 'Final · Game ') + Number(s.leg),
    complete: 'Champion',
  })[s.stage]

// The season may already be on a different day. If the old save has no
// verified record for a completed table, show the edition alone.
export function seasonTableTitle(match, season) {
  const saved = match.twelve
  if (!saved && !season?.sheet) return
  const title = seasonTitle(saved || season.config)
  if (!saved && match.over) return title
  const stage = saved || { stage: season.sheet.stage, day: season.day, leg: season.sheet.leg }
  return title + ' · ' + stageName(stage, true)
}

export function setting(id) {
  const r = room(id) || room(table(id)?.room)
  if (!r) return null
  const index = ['sky', 'scribe', 'exile', 'vault', 'tunnel', 'workshop', 'mint'].includes(r.id)
    ? 2
    : ['council', 'bids', 'garden', 'death', 'prison', 'horology'].includes(r.id)
      ? 1
      : 0
  return { world: 'Vesper', season: index + 1, chapter: chapters[index], room: r.name }
}
export function address(id, full = false) {
  const s = setting(id)
  return s ? s.world + ' · Season ' + s.season + (full ? ' · ' + s.chapter : '') : ''
}
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export function level(x, z) {
  if (z >= -36) return 0
  if (Math.abs(x - Math.round(x / 24) * 24) > 2.56) return -3.6
  return -Math.min(1, (-36 - z) / 9) * 3.6
}
// Compile each room's walkable footprint once. Point tests, keyboard travel
// and route shortcuts use the same obstacles. Coordinates are room-local.
function footprint(r) {
  const walls = [],
    circles = []
  const block = (x0, x1, z0, z1) => walls.push({ x0, x1, z0, z1 })
  // Repeat an obstacle in the four quadrants, optionally exchanging axes.
  const mirror = (x0, x1, z0, z1, swap = false) => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const a = sx < 0 ? -x1 : x0,
          b = sx < 0 ? -x0 : x1,
          c = sz < 0 ? -z1 : z0,
          d = sz < 0 ? -z0 : z1
        block(a, b, c, d)
        if (swap) block(c, d, a, b)
      }
  }
  const edges = (edge, along) => mirror(edge, 13, along, 13, true)
  const { id } = r
  for (const t of tables) {
    if (t.room !== id) continue
    circles.push({ x: t.x - r.x, z: t.z - r.z, radius: t.radius + 0.58 })
    // The posts sit 44 cm behind the pivot. The inner edge overlaps the
    // table disc, while the outside protects the back and side posts.
    for (const seat of seatsAt(t.id)) {
      const rear = 0.07 * seat.scale
      circles.push({
        x: seat.x - r.x + rear * Math.sin(seat.yaw),
        z: seat.z - r.z + rear * Math.cos(seat.yaw),
        radius: 0.54 * seat.scale + 0.108,
      })
    }
  }
  edges(10.95, 2.05)
  edges(10.46, 2.4)
  // Exterior walls close the full width. Shared walls leave a central door.
  for (const d of [-1, 1]) {
    const a = d < 0 ? -13 : 10.95,
      b = d < 0 ? -10.95 : 13
    if (!roomAt(r.x + 24 * d, r.z)) block(a, b, -13, 13)
    if (!roomAt(r.x, r.z + 24 * d)) block(-13, 13, a, b)
    if (r.v === -2) block(2.5 * d - 0.35, 2.5 * d + 0.35, 3.1, 10.95)
  }
  if (id === 'promenade') {
    for (const d of [-1, 1]) {
      circles.push({ x: 5.85 * d, z: -0.6, radius: 2.32 })
      for (const z of [-6, 5.15]) block(d < 0 ? -8.75 : 2.98, d < 0 ? -2.98 : 8.75, z - 1.66, z + 1.66)
    }
    block(-13, -9.65, -13, 13)
    block(9.65, 13, -13, 13)
    block(-13, 13, 9.4, 13)
  }
  if (id === 'orangery') {
    for (const d of [-1, 1]) {
      const side = (x, z0, z1) => block(d < 0 ? -13 : x, d < 0 ? -x : 13, z0, z1)
      side(7.92, -13, -6.88)
      side(2.02, -13, -8.75)
      side(2.02, 10.23, 13)
      for (let i = -4; i <= 4; i++)
        block(7.6 * d - 0.52, 7.6 * d + 0.52, 2.963 * i - 0.54, 2.963 * i + 0.54)
    }
    mirror(10.53, 13, 2.03, 13)
  }
  if (id === 'horology' || id === 'mint') {
    mirror(7.07, 13, 6.97, 13)
    mirror(9.63 - 0.56, 9.63 + 0.56, 4.72 - 0.54, 4.72 + 0.54)
    if (id === 'horology') {
      // Preserve the solid inner edge at x=8.8, one floating point step
      // inside the old centre-distance comparison.
      const inner = 9.42 - 0.62 - 8 * Number.EPSILON
      for (let i = -2; i <= 2; i++) {
        block(inner, 10.04, 4.8 * i - 0.62, 4.8 * i + 0.62)
        block(-10.04, -inner, 4.8 * i - 0.62, 4.8 * i + 0.62)
      }
      mirror(9.8, 13, 5.12, 9.16)
    } else mirror(8.4 - 0.756, 8.4 + 0.756, 3.48 - 0.756, 3.48 + 0.756, true)
  }
  if (id === 'bids') edges(8.93, 2.27)
  if (id === 'scribe') edges(9.58, 2.5)
  if (id === 'workshop') edges(8.55, 3.49)
  if (id === 'exile') {
    block(-2.55, -1.72, 8.91, 9.56)
    block(1.72, 2.55, 8.91, 9.56)
    edges(8.49, 3.6)
  }
  if (id === 'library') {
    edges(9.21, 2.28)
    mirror(8.56, 13, 7.63 - 0.79, 7.63 + 0.79, true)
  }
  if (id === 'cards') edges(9.29, 2.43)
  if (id === 'garden') {
    edges(10.06, 2.33)
    mirror(8.67 - 0.74, 8.67 + 0.74, 3.67 - 0.74, 3.67 + 0.74, true)
    mirror(8.67 - 0.74, 8.67 + 0.74, 8.67 - 0.74, 8.67 + 0.74)
  }
  if (id === 'arena') mirror(8.7 - 1, 8.7 + 1, 8.7 - 1, 8.7 + 1)
  if (id === 'council') mirror(2.25, 9.8, 2.44 - 0.48, 2.44 + 0.48)
  if (id === 'death') {
    mirror(9, 13, 2.5, 13)
    mirror(2.27, 13, 8.87, 13)
  }
  if (['sky', 'vault', 'workshop'].includes(id)) mirror(9.11, 13, 6.37 - 1.22, 6.37 + 1.22, true)
  if (id === 'home' || id === 'dorm') edges(9.98, 2.42)
  if (id === 'home') block(-13, -2, 2, 9)
  if (id === 'dorm') mirror(2, 13, 6.4, 13)
  if (id === 'kitchen') {
    block(-13, 13, 9.4, 13)
    // Both end faces of the supper bench are solid too.
    block(-7 - 4 * Number.EPSILON, 7 + 4 * Number.EPSILON, 3.72, 7.86)
  }
  if (['library', 'prison', 'kitchen'].includes(id)) edges(9.4, 2.7)
  return { walls, circles }
}
const collision = new Map(rooms.map((r) => [r, footprint(r)]))

// Sweep the whole segment against rectangles and discs. A sample spacing
// smaller than a table can still miss a short chord or a furniture corner.
function pass(r, x, z, tx, tz, open) {
  if (!r || (r.id === 'vault' && !open)) return false
  x -= r.x
  z -= r.z
  tx -= r.x
  tz -= r.z
  const dx = tx - x,
    dz = tz - z,
    len = dx * dx + dz * dz
  const { walls, circles } = collision.get(r)
  for (const disc of circles) {
    const a = disc.x - x,
      b = disc.z - z
    const t = len ? Math.min(1, Math.max(0, (a * dx + b * dz) / len)) : 0
    if ((a - t * dx) ** 2 + (b - t * dz) ** 2 < disc.radius ** 2) return false
  }
  const minX = Math.min(x, tx),
    maxX = Math.max(x, tx),
    minZ = Math.min(z, tz),
    maxZ = Math.max(z, tz)
  for (const wall of walls) {
    if (maxX <= wall.x0 || minX >= wall.x1 || maxZ <= wall.z0 || minZ >= wall.z1) continue
    if (!dx || !dz) return false
    if (
      (x > wall.x0 && x < wall.x1 && z > wall.z0 && z < wall.z1) ||
      (tx > wall.x0 && tx < wall.x1 && tz > wall.z0 && tz < wall.z1)
    )
      return false
    const enter = Math.max(
      0,
      ((dx > 0 ? wall.x0 : wall.x1) - x) / dx,
      ((dz > 0 ? wall.z0 : wall.z1) - z) / dz,
    )
    const leave = Math.min(
      1,
      ((dx > 0 ? wall.x1 : wall.x0) - x) / dx,
      ((dz > 0 ? wall.z1 : wall.z0) - z) / dz,
    )
    if (enter < leave - 1e-13) return false
  }
  return true
}
export function clear(x, z, open = false) {
  return Number.isFinite(x) && Number.isFinite(z) && pass(roomAt(x, z), x, z, x, z, open)
}

export function traversable(from, to, open = false) {
  const x = from?.x,
    z = from?.z,
    tx = to?.x,
    tz = to?.z
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(tx) || !Number.isFinite(tz))
    return false
  const start = roomAt(x, z),
    end = roomAt(tx, tz)
  if (!start || !end) return false
  if (start === end) return pass(start, x, z, tx, tz, open)
  if (!clear(x, z, open) || !clear(tx, tz, open)) return false
  // Intersect a long shortcut with the 24 m room grid first. This also
  // covers diagonal crossings and gaps in the floor plan.
  const dx = tx - x,
    dz = tz - z,
    cuts = [0, 1]
  for (let u = Math.min(start.u, end.u); u < Math.max(start.u, end.u); u++)
    cuts.push((24 * u + 12 - x) / dx)
  for (let v = Math.min(start.v, end.v); v < Math.max(start.v, end.v); v++)
    cuts.push((24 * v + 12 - z) / dz)
  cuts.sort((a, b) => a - b)
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i]
    if (a >= b) continue
    const mid = (a + b) / 2
    if (!pass(roomAt(x + mid * dx, z + mid * dz), x + a * dx, z + a * dz, x + b * dx, z + b * dz, open))
      return false
  }
  return true
}
// Clip a requested manual stride to first contact, then spend only its
// tangential component. Test both legs and the straight chord. A slow
// frame must never carry the camera through a corner between paints.
export function slide(from, dx, dz, open = false) {
  const x = from.x, z = from.z
  const goal = { x: x + dx, z: z + dz }
  if (traversable(from, goal, open)) return goal
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || !clear(x, z, open)) return { x, z }

  // A sprint advances at most 1.28 m per frame. Fourteen bisections
  // locate the first obstruction to within a tenth of a millimetre.
  function fractionalStep(start, vx, vz) {
    let lo = 0, hi = 1
    for (let i = 0; i < 14; i++) {
      const t = (lo + hi) / 2
      goal.x = start.x + vx * t
      goal.z = start.z + vz * t
      if (traversable(start, goal, open) && (start === from || traversable(from, goal, open))) lo = t
      else hi = t
    }
    return lo
  }
  const lo = fractionalStep(from, dx, dz)
  const hit = { x: x + dx * lo, z: z + dz * lo }
  function along(ax, az, clip = false) {
    const left = 1 - lo
    const end = { x: hit.x + ax * left, z: hit.z + az * left }
    if (traversable(hit, end, open) && traversable(from, end, open)) return end
    // Keep the usable part of a glide when a chair breaks the curve.
    if (clip) {
      const t = fractionalStep(hit, ax * left, az * left)
      return { x: hit.x + ax * left * t, z: hit.z + az * left * t }
    }
  }
  const room = roomAt(hit.x, hit.z)
  for (const disc of collision.get(room).circles) {
    const nx = hit.x - room.x - disc.x, nz = hit.z - room.z - disc.z
    const length = nx * nx + nz * nz
    const dot = dx * nx + dz * nz
    if (dot < 0 && length < (disc.radius + 0.00011) ** 2) {
      const inward = dot / length
      return along(dx - inward * nx, dz - inward * nz, true)
    }
  }
  // A straight approach should stop, even when its held key stays down.
  if (!dx || !dz) return hit
  return along(dx, 0) || along(0, dz) || hit
}

export function sight(from, to, r) {
  if (r?.id !== 'council' || to.z === from.z) return true
  for (const wall of [r.z - 2.44, r.z + 2.44]) {
    const t = (wall - from.z) / (to.z - from.z)
    const x = Math.abs(from.x + (to.x - from.x) * t - r.x)
    if (t > 0 && t < 1 && x > 2.52 && x < 9.48) return false
  }
  return true
}
// Grid search also routes around tables and walls when clicking another wing.
export function route(from, dest, radius = 1, open = false) {
  if (
    !clear(from?.x, from?.z, open) ||
    !Number.isFinite(dest?.x) ||
    !Number.isFinite(dest?.z) ||
    !Number.isFinite(radius) ||
    radius < 0
  )
    return []
  const queue = [],
    seen = new Set()
  // At the Refectory bench both nearest grid points can be blocked. In
  // the Clock Court a narrow aisle can extend three cells. Only expand
  // when necessary, sweeping each segment before adding a starting node.
  for (let pad = 0; pad <= 3 && !queue.length; pad++) {
    for (let x = Math.floor(from.x) - pad; x <= Math.ceil(from.x) + pad; x++)
      for (let z = Math.floor(from.z) - pad; z <= Math.ceil(from.z) + pad; z++) {
        if (!traversable(from, { x, z }, open)) continue
        queue.push({ x, z })
        seen.add(x * 256 + z)
      }
  }
  queue.sort((a, b) => distance(from, a) - distance(from, b))
  for (let i = 0; i < queue.length; i++) {
    let p = queue[i]
    if (distance(p, dest) <= radius && sight(p, dest, roomAt(p.x, p.z))) {
      let line = []
      while (p) {
        line.unshift({ x: p.x, z: p.z })
        p = p.prev
      }
      const path = []
      let last = from
      // Remove grid zigzags where the straight line stays within the corridor.
      for (let n = 0; n < line.length;) {
        let end = n
        while (end + 1 < line.length && traversable(last, line[end + 1], open)) end++
        path.push((last = line[end]))
        n = end + 1
      }
      return path
    }
    for (let [a, b] of [
      [0, -1],
      [-1, 0],
      [0, 1],
      [1, 0],
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      let x = p.x + a,
        z = p.z + b,
        k = x * 256 + z
      if (
        seen.has(k) ||
        !clear(x, z, open) ||
        !clear(p.x + a * 0.5, p.z + b * 0.5, open) ||
        !traversable(p, { x, z }, open)
      )
        continue
      seen.add(k)
      queue.push({ x, z, prev: p })
    }
  }
  return []
}
export const residents = [
  [
    'Mara',
    -4.53,
    0.5,
    1.02,
    'A high card is worth more on a rich prize. Keep a low one for ash.',
    'crown',
  ],
  [
    'Silas',
    4.18,
    -1.78,
    -1.38,
    'In the Death Room, a single line of five can end a season. Watch for two open ends.',
    'five',
  ],
  [
    'Rook',
    5.14,
    0.08,
    -1.72,
    'The gold plates are numbered. Start in the Library and read the north wall.',
    'tour',
  ],
  [
    'Iris',
    -22,
    -4,
    -0.6,
    'The first mark is seven. There is another plate in the Living Quarters.',
    'cipher',
  ],
  [
    'Juno',
    26,
    4,
    1.3,
    'The second mark is three. The last clue is beyond the northern arch of the arena.',
    'dice',
  ],
  [
    'Sable',
    3,
    -31,
    1.6,
    'Nine is the last mark. The lock waits at the foot of the stairs, under the prison.',
    'lock',
  ],
  [
    'Noor',
    -8,
    27,
    -1.8,
    'A flush needs five of the same suit. The table never breaks ties by suit.',
    'river',
  ],
  [
    'Sol',
    27,
    -46.5,
    0.9,
    'A normal square of order seven totals 175 on every line. Use the middle of the top row for one.',
    'seven',
  ],
  [
    'Perrin',
    -3.16,
    71.85,
    1.15,
    'Walk under the clock to the Orangery. On the left you will find my favourite puzzle, Brass Balance.',
    'scale',
  ],
  [
    'Edda',
    -2.52,
    54.69,
    0.91,
    'Add the two readings that contain the star. Take away the other reading. What is left weighs twice as much as a star.',
    'scale',
  ],
  [
    'Mercer',
    -21.13,
    48.78,
    -1.52,
    'A bell is worth one point. Saving a second for the last bell can be better than winning the first one by two.',
    'bells',
  ],
  [
    'Iona',
    26.82,
    48.86,
    -1.3,
    'When you pick a number, you also pick the row and column your opponent can use. Leave them a difficult sum.',
    'ledger',
  ],
].map(([name, x, z, yaw, hint, game], i) => ({ name, x, z, yaw, hint, game, id: 'bot' + i }))
