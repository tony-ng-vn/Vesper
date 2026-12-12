// First-person dress gloves and refreshments for Vesper. Coordinates are
// millimetres in a separate camera space. No image or model fetches.
const tau = 2 * Math.PI
const { sin, cos, pow, abs, max, min } = Math
const clamp = (x) => max(0, min(1, x))
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
// Whole gesture, lift and release in milliseconds, in step with the cast.
const timing = {
  wave: [2100, 440, 520],
  clap: [2000, 468, 286],
  toast: [2150, 650, 730],
  sip: [2200, 720, 730],
  eat: [2200, 720, 730],
}
const drinks = new Set(['coffee', 'tea', 'water'])
const isItem = (id) => id === 'cake' || drinks.has(id)

// sRGB dye, surface sheen, grain. Static pieces of the same pose share one
// indexed geometry. Fine relief is confined to the material pass.
const leather = [0x402e2a, 0.23, 0.85],
  welt = [0x604535, 0.23, 0.55]
const coat = [0x133436, 0.11, 1],
  collar = [0x184344, 0.16, 0.94],
  cloth = [0xe5d6b9, 0.13, 0.7]
const brass = [0xda9b46, 0.82, 0.18],
  gilt = [0xffd884, 0.84, 0.12],
  ink = [0x182329, 0.31, 0.3],
  stone = [0x007b67, 0.69, 0.1]
const china = [0xffebcc, 0.48, 0.08],
  glaze = [0x15514c, 0.51, 0.15],
  cobalt = [0x246074, 0.56, 0.14]

function parts(T, object) {
  const pos = [],
    shade = [],
    finish = [],
    idx = []
  const v = T.Vector3
  const signPow = (x, p) => Math.sign(x) * pow(abs(x), p)
  const rgb = new Map()
  function point(x, y, z, paint, ao = 1) {
    if (!rgb.has(paint[0])) rgb.set(paint[0], new T.Color(paint[0]))
    const c = rgb.get(paint[0])
    pos.push(x, y, z)
    shade.push(c.r * ao, c.g * ao, c.b * ao)
    const region =
      object === 'sleeve'
        ? paint === coat || paint === collar
          ? 1
          : paint === brass
            ? 2
            : 0
        : isItem(object)
          ? 3
          : object.endsWith('-liquid')
            ? 4
            : 0
    finish.push(paint[1], paint[2], region)
    return pos.length / 3 - 1
  }
  function loop(points, paint) {
    return points.map(([x, y, z, a]) => point(x, y, z, paint, a))
  }
  function stitch(a, b, start = 0, end = 0) {
    for (const [i, p] of a.entries()) {
      if (i >= start && i < end) continue
      const j = (i + 1) % a.length
      idx.push(p, b[i], a[j], a[j], b[i], b[j])
    }
  }
  function join(begin, n, start = 0) {
    for (let j = start; j < n; j++) {
      const a = begin + j,
        b = begin + ((j + 1) % n)
      idx.push(a, a + n, b, b, a + n, b + n)
    }
  }
  // A section is [x, y, z, x radius, z radius, contact darkening].
  function profile(rows, paint, n = 24, round = 1, flute = 0, spin = 0) {
    for (const [k, [x, y, z, w, d = w, ao = 1]] of rows.entries()) {
      const at = pos.length / 3
      for (let j = 0; j < n; j++) {
        const t = (tau * j) / n
        const cut = 1 + flute * cos(18 * t)
        const u = signPow(cos(t), round) * w * cut,
          v = signPow(sin(t), round) * d * cut
        point(x + u * cos(spin) - v * sin(spin), y, z + v * cos(spin) + u * sin(spin), paint, ao)
      }
      if (k) join(at - n, n)
    }
  }
  function lathe(rows, paint, n = 60, x = 0, z = 0, flute = 0) {
    profile(
      rows.map(([y, r, a]) => [x, y, z, r, r, a]),
      paint,
      n,
      1,
      flute,
    )
  }
  // Parallel transport a cross-section along a bent finger, piping or hem.
  function pipe(rows, paint, n = 10, ref = [1, 0, 0], { start = 0, gusset } = {}) {
    const first = pos.length / 3
    let across = new v(...ref)
    const along = new v(),
      other = new v(),
      origin = new v()
    for (const [k, [x, y, z, w, d = w, ao = 1]] of rows.entries()) {
      const at = pos.length / 3
      along
        .fromArray(rows[min(k + 1, rows.length - 1)])
        .sub(origin.fromArray(rows[max(k - 1, 0)]))
        .normalize()
      if (abs(along.dot(across)) > 0.999)
        across.set(0, abs(along.y) > 0.99 ? 0 : 1, abs(along.y) > 0.99 ? 1 : 0)
      other.crossVectors(across, along).normalize()
      across.crossVectors(along, other).normalize()
      if (k < start) continue
      for (let j = 0; j < n; j++) {
        const u = w * cos((tau * j) / n),
          p = d * sin((tau * j) / n)
        point(
          x + u * across.x + p * other.x,
          y + u * across.y + p * other.y,
          z + u * across.z + p * other.z,
          paint,
          ao,
        )
      }
      if (k > start) join(at - n, n, gusset && k > gusset[0] && k <= gusset[1] ? gusset[2] : 0)
    }
    return first
  }
  function bead(x, y, z, rx, ry, rz, paint, n = 12) {
    const rows = []
    for (let j = -3; j <= 3; j++) {
      const k = cos((j * Math.PI) / 6)
      rows.push([x, y + ry * sin((j * Math.PI) / 6), z, rx * k, rz * k, 0.75 + (j + 3) * 0.05])
    }
    profile(rows, paint, n)
  }
  function piping(indices, paint, width) {
    pipe(
      indices.map((i, k) => [
        pos[i * 3],
        pos[i * 3 + 1],
        pos[i * 3 + 2],
        width * (k === 0 || k === indices.length - 1 ? 0.42 : 1),
      ]),
      paint,
      6,
    )
  }
  function mesh(material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('tint', new T.Float32BufferAttribute(shade, 3))
    g.setAttribute('finish', new T.Float32BufferAttribute(finish, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return new T.Mesh(g, material)
  }
  return { profile, lathe, pipe, bead, loop, stitch, piping, mesh }
}

function sleeve({ profile, pipe, bead, loop, stitch }) {
  const rings = (rows, paint) =>
    profile(
      rows.map(([y, w, d, a]) => [0, y, 0, w, d, a]),
      paint,
      32,
      0.91,
    )
  // Ivory shirt, then a folded, faced wool cuff. Only the gold ribbons are
  // reflective. The shape widens towards the elbow.
  // The cloth gathers behind the fitted cuff. Vary the bias of the folds
  // around the forearm so highlights travel across them with each gesture.
  let prev
  for (const [y, w, d, bias, ao] of [
    [-350, 55, 49, 0, 1],
    [-208, 47, 42, 3, 1],
    [-168, 46, 40, 8, 1],
    [-148, 44, 38, 10, 0.94],
    [-134, 45, 40, 10, 0.99],
    [-124, 43.8, 38.9, 7, 0.92],
    [-118, 42.9, 38, 5, 0.84],
    [-111, 45.2, 39, 4, 1],
    [-105, 46, 40.3, 3, 0.91],
    [-97, 45, 39, 1, 0.79],
    [-88, 42, 36, 0, 0.61],
    [-72, 40, 36, 0, 0.75],
  ]) {
    const row = loop(
      Array.from({ length: 32 }, (_, i) => {
        const t = (tau * i) / 32
        const pleat =
          (1.27 * sin(3 * t + y * 0.018) + 0.64 * cos(6 * t - y * 0.016)) * ease((-y - 81) / 22)
        return [
          (w + pleat) * cos(t),
          y + bias * sin(t + 0.24),
          (d + pleat) * sin(t),
          ao * (1 + 0.057 * pleat),
        ]
      }),
      coat,
    )
    if (prev) stitch(prev, row)
    prev = row
  }
  rings(
    [
      [-80, 40, 36],
      [-56, 37, 32, 0.45],
      [-39, 34, 30, 0.7],
      [-25, 33, 27],
      [-15, 32, 26],
      [-13, 31, 25],
      [-12, 27, 20, 0.56],
    ],
    cloth,
  )
  rings(
    [
      [-91, 41, 36, 0.72],
      [-89, 45, 39],
      [-84, 46, 39],
      [-58, 43, 36],
      [-37, 39, 33],
      [-32, 38, 32],
      [-29, 37, 31],
      [-28, 32, 27, 0.43],
    ],
    collar,
  )
  for (const [y, w, d, h] of [
    [-84, 46, 39, 1.2],
    [-77, 45, 38.5, 0.75],
    [-42, 40.2, 34, 0.8],
    [-36, 39.5, 33.1, 1.7],
  ]) {
    rings(
      [
        [y - h - 1, w - 1, d - 1, 0.45],
        [y - h, w + 0.7, d + 0.7, 0.8],
        [y + h, w + 0.7, d + 0.7],
        [y + h + 1, w - 1, d - 1],
      ],
      brass,
    )
  }
  // Button, warm pin, and stitched buttonhole.
  pipe(
    [
      [0, -71, 37.8, 0.55],
      [0, -63, 36.7, 0.7],
      [0, -51, 35.4, 0.7],
      [0, -46, 34.8, 0.55],
    ],
    ink,
    6,
  )
  bead(0, -60, 36, 9.3, 9.3, 4.7, brass, 20)
  bead(0, -60, 38, 7.6, 7.6, 4.4, ink, 20)
  bead(0, -60, 40, 5.8, 5.8, 3.7, stone, 16)
  for (const s of [-1, 1])
    pipe(
      [
        [0, -64, 43, 0.52],
        [s * 3, -60, 44, 0.58],
        [0, -56, 43, 0.5],
      ],
      gilt,
      6,
    )
  for (const dx of [-1, 1]) {
    pipe(
      [
        [dx * 27, -71, 30, 1.2],
        [dx * 22, -52, 31, 1.3],
        [dx * 19, -43, 30, 0.6],
      ],
      coat,
      7,
    )
  }
}
// Bridge the four finger loops directly into the knuckle row. Sharing vertex
// indices across the join keeps the glove smooth all the way to the wrist.
function palm({ pipe, loop, stitch, piping }, clapping) {
  const edges = [-39.3, -19.5, 0.7, 20.4, 38.2]
  const web = [73, 76, 77, 73, 68]
  const fingers = [
    [79, 77, -13, -10],
    [82, 83, -2, -12],
    [80, 77, 9, -14],
    [74, 63, 19, -19],
  ]
  const roots = [],
    top = []
  for (let i = 0; i < 4; i++) {
    const [base, length, stretch, curl] = fingers[i]
    const a = clapping ? stretch * 0.067 : stretch
    const x = (edges[i] + edges[i + 1]) / 2,
      w = (edges[i + 1] - edges[i]) / 2
    const sides = []
    const levels = [
      [0, 1, 0.82],
      [0.078, 1.015, 0.98],
      [0.16, 0.97, 1],
      [0.31, 0.9, 0.98],
      [0.38, 0.942, 0.95],
      [0.422, 0.894, 0.73],
      [0.449, 0.939, 1],
      [0.48, 0.91, 1],
      [0.63, 0.813, 0.98],
      [0.682, 0.817, 0.79],
      [0.71, 0.85, 0.97],
      [0.824, 0.8, 1],
      [0.9, 0.744, 1],
      [0.956, 0.594, 1],
      [0.989, 0.314, 0.92],
      [1, 0.001, 0.81],
    ]
    let last = null
    for (const [k, r, ao] of levels) {
      const xc = x + a * k + sin(k * Math.PI) * (i - 1) * 0.78
      const yc = base + length * k
      const zc = -1 + (clapping ? -1.8 : curl) * k * k + sin(k * Math.PI) * 2.2
      const points = []
      for (let j = 0; j < 12; j++) {
        const u = cos((tau * j) / 12),
          v = sin((tau * j) / 12)
        const h = web[i] + ((web[i + 1] - web[i]) * (1 + u)) / 2 + 4.8 * abs(v)
        const y = yc + (h - base) * max(0, 1 - k * 4.1) - ((clapping ? 0 : k * r * w) * u * a) / length
        points.push([
          xc + u * r * w,
          y,
          zc + v * r * (w * 1.09 + (clapping ? 0 : max(0, -curl * k * 0.105))),
          ao,
        ])
      }
      if (k === 0) roots.push(points)
      const row = loop(points, leather)
      if (!last) top.push(row)
      else stitch(last, row)
      last = row
      if (k > 0.07 && k < 0.89) {
        const p = points[i < 2 ? 4 : 2]
        sides.push([p[0], p[1], p[2], 0.41])
      }
    }
    pipe(sides, welt, 5)
  }
  const palmEdge = [],
    palmEnd = []
  for (let face = 0; face < 2; face++) {
    for (let k = 0; k < 24; k++) {
      const finger = face ? Math.floor(k / 6) : 3 - Math.floor(k / 6)
      const j = 6 * face + (k % 6)
      palmEdge.push(roots[finger][j])
      palmEnd.push(top[finger][j])
    }
  }
  let last
  const palmRows = []
  for (const [y, x, width, depth, ao] of [
    [-29, 1, 25, 17, 0.36],
    [-13, 1, 27, 19, 0.57],
    [-7, 0, 28, 20, 1],
    [-3, 0, 26, 18, 0.79],
    [1, 0, 27, 18, 1],
    [9, -1, 28, 17, 0.98],
    [19, -2, 32, 18, 1],
    [32, -2, 37, 18, 1],
    [48, -1, 39, 16, 1],
    [58, 0, 40, 15, 1],
  ]) {
    const row = loop(
      palmEdge.map((point, k) => {
        const t = (k * tau) / 48
        const q = sin(t)
        const blend = ease((y - 26) / 44)
        const ridge = (abs(point[2] + 1) - 5) * 0.146 * blend
        return [
          (x + cos(t) * width) * (1 - blend) + point[0] * blend,
          y + 0.18 * blend * (point[1] - 75),
          Math.sign(q) * (pow(abs(q), 0.69) * depth + ridge * abs(q)) - 1,
          ao,
        ]
      }),
      leather,
    )
    if (last) stitch(last, row, 19, y >= 32 ? 29 : 19)
    last = row
    palmRows.push(row)
  }
  const knuckles = loop(
    palmEdge.map(([x, y, z], k) => {
      const side = k === 0 || k === 24 ? 0 : k < 24 ? 1 : -1
      const d = 10.45 + 0.316 * abs(z + 1)
      return [x, y - 7, side * d * pow(max(0.01, 1 - pow(abs(x) / 39.8, 6)), 0.39) - 1, 0.965]
    }),
    leather,
  )
  stitch(last, knuckles)
  stitch(knuckles, palmEnd)
  for (const side of [-1, 0, 1]) {
    const x = side * 16
    pipe(
      [
        [side * 9, 7, 15, 0.46],
        [side * 11, 15, 16, 0.9],
        [side * 12, 25, 16.9, 0.91],
        [x * 0.92, 36, 16, 0.98],
        [x, 49, 14.3, 0.84],
        [x, 59 - abs(side) * 5, 13.1, 0.29],
      ],
      welt,
      7,
    )
  }
  const distance = clapping ? 8 : 25
  const thumbStart = pipe(
    [
      [-14, 20, -5, 14, 13, 0.8],
      [-27, 27, -4, 17, 16],
      [-35, 37, -3, 16, 16],
      [-39 - distance * 0.31, 45, -3, 13.7, 14],
      [-42 - distance * 0.54, 53, -4, 11.6, 11.9],
      [-43 - distance * 0.64, 59, -4.8, 10.7, 11.4, 0.81],
      [-43 - distance * 0.75, 64, -5, 11.3, 11.5],
      [-43 - distance * 0.92, 73, -6, 9.8, 10],
      [-43 - distance, 78, -7, 8],
      [-44 - distance, 81.5, -7, 6],
      [-44 - distance, 83.5, -7, 3],
      [-44 - distance, 84, -7, 0.1],
    ],
    leather,
    26,
    [0, 0, 1],
    { start: 3 },
  )
  const rim = []
  for (let k = 9; k > 6; k--) rim.push(palmRows[k][19])
  for (let j = 19; j < 29; j++) rim.push(palmRows[6][j])
  for (let k = 6; k < 9; k++) rim.push(palmRows[k][29])
  for (let j = 29; j > 19; j--) rim.push(palmRows[9][j])
  stitch(
    rim,
    rim.map((_, i) => thumbStart + ((i + 24) % 26)),
  )
  const run = Array.from({ length: 8 }, (_, k) => thumbStart + 26 * k)
  piping([palmRows[5][19], palmRows[6][19], palmRows[7][19], ...run], welt, 0.47)
}
function grip({ pipe, stitch, piping }, cake) {
  const base = pipe(
    [
      [119, -70, 85, 25, 18, 0.35],
      [105, -60, 76, 27, 19, 0.6],
      [96, -52, 69, 29, 20, 0.84],
      [93, -51, 68, 28, 19, 0.96],
      [86, -44, 56, 30, 20],
      [76, -34, 40, 33, 21],
      [69, -25, 26, 37, 21],
      [65, -13, 12, 39, 20],
      [63, -8, 0, 37, 19],
      [62, -7, -12, 33, 16],
      [59, -6, -23, 29, 8, 0.74],
    ],
    leather,
    20,
    [0, 1, 0],
    { gusset: [4, 7, 5] },
  )
  for (let k = 0; k < 4; k++) {
    const y = 19 - k * 18.5
    const radius = k === 3 ? 8.1 : 9.75
    const arc = [1.75, 1.92, 1.83, 1.59][k]
    pipe(
      [
        // Return the knuckle into the palm. The far face can become
        // visible between the forefinger and the cup when raised to sip.
        [68, y * 0.6 - 3, 19, 0.02, 0.02],
        [67, y * 0.75 - 1, 13, 0.85 * radius, 0.95 * radius],
        [65, y * 0.9, 7, radius, 1.06 * radius],
        [63, y, 1, radius, 0.98 * radius, 0.94],
        ...[
          [0, 1],
          [0.26, 1.06],
          [0.32, 0.93],
          [0.39, 1],
          [0.54, 1],
          [0.64, 0.9],
          [0.72, 0.91],
          [0.91, 0.79],
          [0.96, 0.62],
          [1, 0.02],
        ].map(([t, r]) => {
          const angle = 0.16 + t * arc
          // Close the knuckles around the rounded square parchment when
          // holding a pastry and the tapered bowl for refreshments.
          const round = (abs(cos(angle)) ** 5 + abs(sin(angle)) ** 5) ** -0.2
          const d = cake
            ? (radius + (k === 3 ? 40.4 : 38.25)) * round + 7 * (1 - t) ** 5
            : radius + 47 - k * 3.3 + 5 * (1 - t) ** 4
          return [
            cos(angle) * d,
            y - (k === 3 ? 1 : 3) * t,
            -sin(angle) * d,
            r * radius,
            r * radius,
            0.87,
          ]
        }),
      ],
      leather,
      12,
      [0, 1, 0],
    )
  }
  // Thenar pad and the thumb nearest the visitor.
  const thumb = [
    [88, -31, 54, 14, 15, 0.74],
    [80, -15, 49, 19, 18],
    [68, -3, 47, 18, 16.7],
    [59, 7, 46, 15, 14],
    [49, 13, 46, 13.9, 14],
    [38, 15, 49, 12.4, 13],
    [28, 15, 52, 12.7, 13],
    [25, 15, 53, 11.7, 12, 0.78],
    [21, 14, 54, 12.2, 12.5],
    [12, 13, 56, 11.7, 11.7],
    [2, 10, 57, 10, 10],
    [-4, 8, 57, 7, 7],
    [-7, 6, 57, 0.1],
  ]
  const wrap = (rows) =>
    cake ? rows.map(([x, y, z, ...r]) => [x, y, z - ease((43 - x) / 36) * 5, ...r]) : rows
  const thumbStart = pipe(wrap(thumb), leather, 16, [0, 1, 0], { start: 2 })
  // The thumb grows through a gusset in the back of the glove. Share the
  // perimeter vertices so the leather rounds the joint without a gap.
  const rim = [140, 120, 100, 80, 81, 82, 83, 84, 85, 105, 125, 145, 144, 143, 142, 141]
  stitch(
    rim.map((i) => base + i),
    rim.map((_, i) => thumbStart + ((i + 14) % 16)),
  )
  const run = Array.from({ length: 10 }, (_, k) => thumbStart + 16 * k + 3)
  piping([base + 42, base + 62, base + 82, ...run], welt, 0.58)
  piping([base + 46, base + 66, base + 86, base + 106, base + 126, base + 146], welt, 0.48)
}
function cup({ lathe, pipe }, id) {
  const blue = id === 'water',
    tea = id === 'tea'
  const clay = blue ? cobalt : tea ? china : glaze
  const enamel = tea ? glaze : blue ? ink : china
  lathe(
    [
      [-51, 0.1, 0.45],
      [-51, 28, 0.63],
      [-50, 33],
      [-46, 33],
      [-45, 30, 0.8],
      [-43, 30, 0.72],
      [-41, 33, 0.9],
      [-36, 36],
      [-27, 39],
      [-9, 42],
      [12, 46],
      [27.3, 47.6, 0.78],
    ],
    clay,
    72,
    0,
    0,
    blue ? 0.018 : 0.004,
  )
  lathe(
    [
      [-50, 32],
      [-49.3, 34],
      [-47.2, 34],
      [-46.6, 32],
    ],
    brass,
  )
  lathe(
    [
      [25.8, 46.35],
      [26, 48.85],
      [27.8, 48.99],
      [28.4, 47.9],
    ],
    brass,
  )
  lathe(
    [
      [28, 48],
      [29, 48.4],
      [39.4, 49],
      [40, 48],
    ],
    enamel,
  )
  const thread = []
  for (let j = 0; j <= 96; j++) {
    const t = (tau * j) / 96
    thread.push([49 * cos(t), 34 + 3.48 * cos(t * 16), 49 * sin(t), 0.63])
  }
  pipe(thread, brass, 5, [0, 1, 0])
  // The compass is laid over the tapered face, clear of the thumb.
  function stamp(u, v, d) {
    const y = v - 5,
      r = (y < -9 ? 42 + (y + 9) / 6 : 42 + ((y + 9) * 4) / 21) + 0.46
    const a = u / 43 - 0.505
    return [sin(a) * r, y, cos(a) * r, d]
  }
  const ring = [],
    rose = []
  for (let i = 0; i <= 40; i++) {
    const t = (tau * i) / 40
    ring.push(stamp(12.6 * cos(t), 12.6 * sin(t), 0.72))
  }
  for (let i = 0; i <= 16; i++) {
    const t = (tau * i) / 16,
      r = i % 2 ? 3.45 : i % 4 ? 7.1 : 10.2
    rose.push(stamp(r * cos(t), r * sin(t), 0.61))
  }
  pipe(ring, brass, 6, [0, 0, 1])
  pipe(rose, gilt, 5, [0, 0, 1])
  lathe(
    [
      [39, 48],
      [40, 49.8],
      [41.3, 49.9],
      [41.4, 48],
    ],
    brass,
  )
  lathe(
    [
      [41, 49],
      [45, 50],
      [46, 49.7],
      [46.6, 48.5],
      [46, 47.2],
      [44, 46.45],
      [33, 45.2, 0.69],
      [12, 42.4, 0.46],
      [9, 0.1, 0.45],
    ],
    clay,
    72,
  )
  lathe(
    [
      [43.6, 49],
      [44.1, 50.35],
      [46, 50.4],
      [47, 49.5],
      [47.2, 47.4],
      [46, 46],
      [44, 45.9],
      [43.5, 47],
    ],
    gilt,
    72,
  )
}

function liquid({ lathe, pipe, bead, profile, loop, stitch }, id) {
  const coffee = id === 'coffee',
    tea = id === 'tea'
  const paint = [coffee ? 0x240e08 : tea ? 0x9a490e : 0x507a89, 0.68, 0.013]
  // The meniscus overlaps the inner wall, hiding the animated tilt.
  lathe(
    [
      [1.7, 46, 0.55],
      [0.32, 44, 0.81],
      [0, 41, 0.96],
      [0, 0.01, 1],
    ],
    paint,
    64,
  )
  if (tea) {
    const petal = [0xfff7dc, 0.22, 0.16],
      saffron = [0xe9a22f, 0.18, 0.27],
      leaf = [0x718033, 0.32, 0.26]
    // Jasmine flowers float just above the amber surface.
    for (const [x, z, r, angle] of [
      [-9, -11, 1.23, 0.44],
      [16, 9, 0.85, -0.55],
    ]) {
      for (let i = 0; i < 6; i++) {
        const t = angle + (tau * i) / 6
        const u = x + 4.2 * r * cos(t),
          v = z + 4.2 * r * sin(t)
        profile(
          [
            [u, 0.14, v, 0.1, 0.1, 0.63],
            [u, 0.9, v, 4.9 * r, 2.6 * r, 0.83],
            [u, 2, v, 4.7 * r, 2.2 * r],
            [u, 2.5, v, 0.1, 0.1],
          ],
          petal,
          10,
          1,
          0,
          t,
        )
      }
      bead(x, 2.84, z, 2.45 * r, 1.82, 2.4 * r, saffron)
      const turn = x < 0 ? -0.47 : 0.63
      const u = x + Math.sign(x) * 10 * r * cos(turn),
        v = z + Math.sign(x) * 10 * r * sin(turn)
      profile(
        [
          [u, 0, v, 0.05, 0.05, 0.45],
          [u, 1, v, 8 * r, 3.5 * r],
          [u, 1.9, v, 0.1, 0.1],
        ],
        leaf,
        14,
        1,
        0,
        turn,
      )
    }
  } else if (coffee) {
    // A rim of crema leaves the centre of the black coffee unobstructed.
    const crema = [0xa4561d, 0.28, 0.25],
      foam = [0xd48f49, 0.31, 0.14]
    const band = (radius, height, ao, amount) =>
      loop(
        Array.from({ length: 96 }, (_, i) => {
          const t = (tau * i) / 96
          const r = radius + amount * (0.98 * cos(t * 5) + 0.51 * sin(t * 13) + 0.19 * cos(t * 33))
          return [r * cos(t), height, r * sin(t), ao]
        }),
        crema,
      )
    const outer = band(43.5, 1.12, 0.56, 0),
      middle = band(41, 1.1, 1, 0.41),
      inner = band(39, 0.42, 0.72, 1.43)
    stitch(outer, middle)
    stitch(middle, inner)
    for (let j = 0; j < 17; j++) {
      const t = 2.23 + j * 0.19,
        r = 39.1 + 1.41 * sin(j * 0.79) + 0.81 * cos(j * 1.24)
      const size = 0.56 + 0.77 * sin(j * 4.7) ** 2
      bead(r * cos(t), 0.82, r * sin(t), size, size * 0.88, size, foam, 8)
    }
  } else {
    // Cut mineral ice. The frosted faces convey water even on flat displays.
    for (const [x, z, r, angle] of [
      [-15, 10, 11, 0.21],
      [7, -11, 11, -0.23],
      [17, 15, 9, 0.63],
    ]) {
      profile(
        [
          [x, 0, z, r, r, 0.64],
          [x, 5, z, r, r],
          [x, 7, z, r - 1.2, r - 1.2],
          [x, 7, z, 0.01, 0.01],
        ],
        [0xa3c8d0, 0.5, 0.21],
        16,
        0.34,
        0,
        angle,
      )
    }
  }
}

function petitFour({ profile, bead, pipe }) {
  const honey = [0xbb5c11, 0.49, 0.14],
    sponge = [0xd99544, 0.125, 1],
    cream = [0xffe4be, 0.18, 0.77]
  const cherry = [0xa91922, 0.39, 0.25],
    leaf = [0x3e772b, 0.3, 0.43]
  const sheet = (y, h, w, d, m, round = 0.38) => {
    profile(
      [
        [0, y, 0, 0.01, 0.01, 0.35],
        [0, y, 0, w - 1, d - 1, 0.52],
        [0, y + 0.9, 0, w, d],
        [0, y + h - 1, 0, w, d],
        [0, y + h, 0, w - 1, d - 1],
        [0, y + h, 0, 0.01, 0.01],
      ],
      m,
      32,
      round,
    )
  }
  // The folded parchment leaves one side of the layers visible.
  sheet(-44, 3, 40.8, 40.6, cloth)
  for (let k = 0; k < 3; k++) {
    const y = -41 + k * 24
    sheet(y, 11, 37.8, 37.4, sponge)
    sheet(y + 11, 8, 37.6, 37.1, cream)
    sheet(y + 19, 5, 37.8, 37.5, [0x8f4916, 0.25, 0.6])
  }
  sheet(30.6, 8, 38.5, 38.5, honey)
  sheet(-42, 15, 40, 39, cloth)
  sheet(-32, 2, 40.5, 39.4, brass)
  for (let k = 0; k < 7; k++) bead(-27 + 9 * k, 39, -27, 4.6, 4.5, 4.7, cream)
  for (let k = 0; k < 4; k++) {
    const r = 1 - k * 0.2
    bead(0, 39 + k * 3, 0, 15 * r, 5 * r, 15 * r, cream)
  }
  bead(0, 53, 0, 11.6, 11.6, 11.6, cherry, 20)
  pipe(
    [
      [0, 61, 0, 1.3],
      [2, 66, -1, 0.95],
      [8, 73, -1, 0.9],
      [14, 75, -1, 0.75],
    ],
    leaf,
    7,
  )
  pipe(
    [
      [-5, 48, 3, 0.9],
      [-11, 53, 5, 6, 2],
      [-18, 57, 6, 6.2, 2],
      [-29, 58, 5, 0.6],
    ],
    leaf,
    8,
    [0, 0, 1],
  )
  const caramel = [0xffbe56, 0.43, 0.17]
  for (const [x, z] of [
    [-22, 15],
    [-11, 15],
    [0, 15],
    [11, 15],
    [22, 15],
    [-16.5, 24.5],
    [-5.5, 24.5],
    [5.5, 24.5],
    [16.5, 24.5],
  ]) {
    const cell = Array.from({ length: 7 }, (_, k) => [
      x + 5.33 * sin((tau * k) / 6),
      38.85,
      z + 5.33 * cos((tau * k) / 6),
      0.61,
    ])
    pipe(cell, caramel, 5, [0, 1, 0])
  }
}

// A single opaque pass. The two broad lights follow the warm gallery side
// and the cooler windows. Screen derivatives attenuate grain at a distance.
function finishMaterial(T) {
  return new T.ShaderMaterial({
    uniforms: {
      coatFactor: { value: new T.Vector3(1, 1, 1) },
      trimFactor: { value: new T.Vector3(1, 1, 1) },
      probe: { value: new T.Vector3(1, 1, 1) },
      incident: { value: new T.Vector4(0, 1, 0, 0) },
    },
    vertexShader: `
      attribute vec3 tint;
      attribute vec3 finish;
      uniform vec3 coatFactor, trimFactor;
      varying vec3 pigment, normalEye, eye, here;
      varying vec3 surface;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        normalEye=normalMatrix*normal;
        eye=-p.xyz;
        here=position;
        pigment=tint;
        if(finish.z==1.)pigment*=coatFactor;
        if(finish.z==2.)pigment*=trimFactor;
        surface=finish;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader: `
      uniform vec3 probe;
      uniform vec4 incident;
      varying vec3 pigment, normalEye, eye, here;
      varying vec3 surface;
      float fleck(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main(){
        vec3 V=normalize(eye),N=normalize(normalEye);
        vec3 sun=normalize(vec3(-.62,1.,.54));
        vec3 rim=normalize(vec3(.78,.32,-.49));
        float gloss=surface.x;
        float d=mix(max(0.,dot(N,sun)),max(0.,dot(N,incident.xyz)),incident.w);
        float edge=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float fill=smoothstep(-.81,.92,N.y);
        vec3 light=mix(vec3(.21,.155,.134),vec3(.68,.75,.86),fill);
        light+=vec3(1.26,.968,.68)*d+vec3(.76,.49,.23)*max(0.,dot(N,rim));
        vec3 col=pigment*light;
        vec3 reflectView=reflect(-V,N);
        float metal=smoothstep(.70,.8,gloss);
        float spec=pow(max(dot(N,normalize(V+sun)),0.),mix(12.,104.,gloss));
        // Blend contributions, never opposing direction vectors. The
        // falloff of the reflected lobe matches the half-angle highlight.
        spec=mix(spec,pow(max(0.,dot(reflectView,incident.xyz)),mix(3.,26.,gloss)),incident.w);
        float soft=pow(max(dot(N,normalize(V+rim)),0.),27.);
        float window=smoothstep(.83,.986,reflectView.y)*(.43+.55*smoothstep(.058,.16,abs(reflectView.x)));
        float glint=pow(max(dot(reflectView,normalize(vec3(-.31,.48,-.78))),0.),100.);
        vec3 highlight=mix(vec3(1.,.81,.56),pigment,metal);
        col+=highlight*(spec*(.48+2.8*gloss)+soft*1.15+glint*1.42)*gloss;
        col+=vec3(.63,.76,1.)*window*gloss*.52+vec3(.38,.27,.2)*edge*(.15+gloss);
        float grain=fleck(floor(here*1.91))-.5;
        float visibility=1.-smoothstep(.87,3.2,length(fwidth(here)));
        col*=1.+surface.y*.23*grain*visibility;
        // Cashmere twill is visible only at close viewing distances.
        if(surface.z>.5 && surface.z<1.5){
          vec2 thread=vec2(here.x+here.z*.5,here.y);
          float twill=sin(5.*thread.x+4.*thread.y)*sin(4.9*thread.y-4.1*thread.x);
          col*=1.+twill*.12*visibility;
        }
        if(surface.z>2.5 && surface.z<3.5){
          // The holder’s thumb rests across the near face of the service.
          float pad=length(vec2(min(here.x-8.,0.),here.y-11.-.15*here.x));
          float contact=(1.-smoothstep(7.,23.,pad))*smoothstep(8.,28.,here.z);
          col*=1.-contact*.66;
        }
        if(surface.z>3.5){
          float radius=length(here.xz);
          col*=1.-smoothstep(29.,47.,radius)*.55;
          if(gloss>.65){
            // A soft reflection of the gallery panes. The meniscus catches
            // their edges and the ice casts a contact shadow into the water.
            vec2 pane=here.xz+vec2(34.,44.)*V.xz;
            float seam=abs(fract((pane.x+.34*pane.y)*.077)-.5);
            float panes=smoothstep(.035,.115,seam)*(1.-smoothstep(7.,20.,abs(pane.y-15.)));
            col+=vec3(.22,.25,.29)*panes*(1.-smoothstep(22.,42.,radius));
            col+=vec3(.35,.27,.2)*smoothstep(40.,45.,radius);
            if(pigment.b>pigment.r){
              float ice=min(length(here.xz-vec2(-15.,10.)),length(here.xz-vec2(7.,-11.)));
              ice=min(ice,length(here.xz-vec2(17.,15.))+2.);
              col*=.53+.47*smoothstep(9.,16.,ice);
            }
          }
        }
        col*=mix(vec3(1.),probe,.88);
        gl_FragColor=vec4(col/(1.+col*.39),1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

export function createHands(T) {
  const camera = new T.PerspectiveCamera(52, 1, 15, 1500)
  const height = 2 * Math.tan((camera.fov * Math.PI) / 360)
  const studio = new T.Scene()
  const cache = new Map()
  const material = finishMaterial(T)
  let hold, wave, clap
  let dye, accent
  const dyed = new T.Color()
  const incoming = new T.Vector3()
  const eyeRotation = new T.Quaternion()
  function keyLight(cam, direction) {
    const key = material.uniforms.incident.value
    if (!direction || !cam.quaternion) return key.set(0, 1, 0, 0)
    const amount = incoming.fromArray(direction).length()
    if (!Number.isFinite(amount) || amount < 1e-5) return key.set(0, 1, 0, 0)
    // Measure before normalization. A diffuse room has little preferred
    // direction, while a window can move the glint as the player turns.
    incoming.multiplyScalar(1 / amount).applyQuaternion(eyeRotation.copy(cam.quaternion).invert())
    key.set(incoming.x, incoming.y, incoming.z, min(0.79, amount * 1.18))
  }
  const stock = new T.Color(collar[0]),
    trim = new T.Color(brass[0])
  function tint(value, base, out) {
    if (typeof value !== 'string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value))
      return out.set(1, 1, 1)
    dyed.setStyle(value)
    out.set(dyed.r / base.r, dyed.g / base.g, dyed.b / base.b)
  }

  function light(v) {
    return Number.isFinite(v) ? max(0.65, min(1.5, v)) : 1
  }
  function piece(name, make) {
    if (!cache.has(name)) {
      const p = parts(T, name)
      make(p)
      cache.set(name, p.mesh(material))
    }
    return cache.get(name).clone()
  }
  function glove(side, clapping) {
    const root = new T.Group()
    root.visible = false
    const arm = piece('sleeve', sleeve)
    const hand = piece(clapping ? 'closed' : 'open', (p) => palm(p, clapping))
    arm.rotation.set(-0.52, 0, 0.31, 'ZXY')
    root.add(arm, hand)
    studio.add(root)
    return { root, side, arm, hand }
  }
  function service(id) {
    if (!hold) {
      const root = new T.Group()
      const arm = piece('sleeve', sleeve)
      arm.position.set(93, -51, 68)
      arm.rotation.set(-0.49, 0, 0.93, 'ZXY')
      root.add(arm)
      studio.add(root)
      hold = { root, id: null }
    }
    if (hold.id === id) return
    const root = hold.root
    if (!hold.hand || (id === 'cake') !== (hold.id === 'cake')) {
      if (hold.hand) root.remove(hold.hand)
      hold.hand = piece(id === 'cake' ? 'cake-grip' : 'grip', (p) => grip(p, id === 'cake'))
      root.add(hold.hand)
    }
    if (hold.object) root.remove(hold.object)
    if (hold.fill) root.remove(hold.fill)
    hold.object = piece(id, id === 'cake' ? petitFour : (p) => cup(p, id))
    root.add(hold.object)
    hold.fill = null
    if (drinks.has(id)) {
      hold.fill = piece(id + '-liquid', (p) => liquid(p, id))
      root.add(hold.fill)
    }
    hold.id = id
  }
  function draw(renderer, cam, seconds, state, reduced, moving) {
    if (!state) return
    const { motion, now } = state
    const elapsed = motion ? now - motion.at : -1
    const move = timing[motion?.id]
    const action = move && elapsed >= 0 && elapsed < move[0] ? motion.id : null
    const drinking = action === 'sip',
      eating = action === 'eat'
    const item = drinking || eating ? motion.item || state.holding : state.holding
    const hasItem = isItem(item)
    const waving = action === 'wave',
      clapping = action === 'clap'
    if (!hasItem && !waving && !clapping) return

    if (dye !== state.dye) {
      dye = state.dye
      tint(dye, stock, material.uniforms.coatFactor.value)
    }
    if (accent !== state.accent) {
      accent = state.accent
      tint(accent, trim, material.uniforms.trimFactor.value)
    }
    keyLight(cam, state.direction)
    const probe = state.light
    material.uniforms.probe.value.set(light(probe?.[0]), light(probe?.[1]), light(probe?.[2]))
    if (cam.aspect !== camera.aspect) {
      camera.aspect = cam.aspect
      camera.updateProjectionMatrix()
    }
    const ratio = camera.aspect
    const presence = action
      ? reduced
        ? 1
        : ease(elapsed / move[1]) * ease((move[0] - elapsed) / move[2])
      : 0
    const beat = reduced ? 0 : sin(seconds * (moving ? 9.6 : 1.93))
    const handSize = min(1, ratio / 0.91)
    const applause = clapping && !reduced ? cos(elapsed * 0.015) * presence * 0.016 : 0
    const step = moving ? 0.007 : state.rest ? 0.0006 : 0.0017
    for (const o of studio.children) o.visible = false

    if (hasItem) {
      service(item)
      const root = hold.root
      root.visible = true
      const toast = action === 'toast' ? presence : 0
      const near = (drinking || eating) && !reduced ? presence : 0
      const gone =
        (drinking || eating) && !isItem(state.holding) && !reduced ? ease((elapsed - 1470) / 730) : 0
      const lift = clapping ? presence : 0
      const depth = 524 + toast * 47 - near * 301 - 52 * lift
      const rx = 0.218 + 0.027 * toast + near * (drinking ? 0.36 : 0.04) + beat * step
      const ry = -0.18 + 0.1 * toast
      const rz = 0.038 + beat * step - 0.05 * toast - 0.038 * near
      root.position.set(
        min(0.207 * ratio, 0.63) * height * depth * (1 - 0.88 * near - 0.43 * toast - lift) +
          beat * step * 120 +
          67 * handSize * lift,
        (-0.232 + beat * step + 0.204 * toast - 0.05 * near - 0.83 * gone + 0.119 * lift + applause) *
          height *
          depth,
        -depth,
      )
      root.scale.setScalar(handSize)
      root.rotation.set(rx, ry, rz, 'XYZ')
      if (hold.fill) {
        const slope = min(0.3, rx) + beat * step * 0.57
        hold.fill.rotation.set(-slope, 0, -rz * 0.83)
        hold.fill.scale.z = 1 / cos(slope)
        hold.fill.position.y = 34.3 - 5.8 * near
      }
    }

    if (waving) {
      wave ??= glove(-1, false)
      const side = wave.side
      const depth = 475
      const greeting = reduced ? 0 : sin(((elapsed - 410) * tau) / 699) * 0.34 * presence
      const { root, arm, hand } = wave
      root.visible = true
      root.scale.set(side * handSize, handSize, handSize)
      const rise = reduced ? 0 : cos(elapsed * 0.012) * presence * 0.014
      root.position.set(
        (0.228 * side + 0.052 * greeting) * ratio * height * depth,
        (-0.192 - 0.89 * (1 - presence) + beat * 0.005 + rise) * height * depth,
        -depth,
      )
      hand.rotation.set(-0.23, 0.16 + 0.28 * greeting, 0.125 + greeting, 'ZXY')
      arm.rotation.set(-0.54, 0, 0.31 + greeting * 0.23, 'ZXY')
    }
    if (clapping) {
      clap ??= [glove(-1, true), glove(1, true)]
      // Contact at 540, 920, 1300 and 1680ms. Tap a held cup or
      // pastry with the spare hand, preserving the occupied grip.
      const open = reduced ? 0.26 : sin((Math.PI * (elapsed - 540)) / 380) ** 2
      for (const { root, side, arm, hand } of clap) {
        if (hasItem && side === 1) continue
        root.visible = true
        root.scale.set(side * handSize, handSize, handSize)
        if (hasItem) {
          const service = hold.root.position
          const clearance = item === 'cake' ? 61.8 : 68
          root.position.set(
            service.x - (clearance + 152 * open) * handSize - (1 - presence) * 169,
            service.y - 48 * handSize - 326 * (1 - presence),
            service.z + 30 * handSize,
          )
          arm.rotation.set(-0.54, 0, 0.83 + open * 0.075, 'ZXY')
          hand.rotation.set(-0.59, Math.PI / 2 - 0.28 * open, 0.064 + 0.116 * open, 'ZXY')
          continue
        }
        root.position.set(
          side * (23.45 + 101 * open) * handSize,
          (-0.208 - 0.84 * (1 - presence) + open * 0.021 + 0.011 * side + applause) * height * 467,
          -467 + 8 * open,
        )
        arm.rotation.set(-0.55, 0, 0.6 + open * 0.13, 'ZXY')
        hand.rotation.set(-0.29 - 0.025 * side, Math.PI / 2 - 0.37 * open, 0.082 + 0.088 * open, 'ZXY')
      }
    }

    // This is the final render pass. Preserve the colour target and aggregate
    // statistics with the scene. Nothing here changes the world's camera.
    const auto = renderer.autoClear,
      reset = renderer.info.autoReset
    try {
      renderer.autoClear = false
      renderer.info.autoReset = false
      renderer.clearDepth()
      renderer.render(studio, camera)
    } finally {
      renderer.autoClear = auto
      renderer.info.autoReset = reset
    }
  }
  draw.dispose = () => {
    for (const model of cache.values()) model.geometry.dispose()
    cache.clear()
    studio.clear()
    material.dispose()
    hold = wave = clap = null
  }
  return draw
}
