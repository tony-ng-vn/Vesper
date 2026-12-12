import { bayCentres, collections } from './cases.js'
// Interior kit in metres. All opaque components travel through the house mesh
// compiler so true profiles, floor shadows and collision can be checked together.
const pi = Math.PI,
  tau = 2 * pi
const both = [-1, 1]
const brass = 0xb48141,
  gold = 0xeab469,
  bronze = 0x765038,
  iron = 0x29282c,
  ebony = 0x281c19
const walnut = 0x613729,
  mahogany = 0x54251c,
  ivory = 0xf3deb8,
  jade = 0x18514d
const library = new Map()
const materials = new Map()
function stock(name, make) {
  if (!library.has(name)) library.set(name, make())
  return library.get(name)
}
function tools(k) {
  const { T, add, box, cyl, scan, glow } = k
  function art(name) {
    if (!scan) return { uuid: 'decor-' + name }
    if (!materials.has(name)) {
      const t = scan('furnish-' + name + '.webp', true)
      t.colorSpace = T.SRGBColorSpace
      materials.set(name, t)
    }
    return materials.get(name)
  }
  const timber = (x, y, z, w, h, d, c = walnut, roll = 0) => box(x, y, z, w, h, d, c, 2, roll)
  const metal = (x, y, z, w, h, d, c = brass, roll = 0) => box(x, y, z, w, h, d, c, 1, roll)
  function rod(a, b, r, c = brass, kind = 1) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const len = Math.hypot(x, y, z)
    if (len < 0.0001) return
    const axis = stock('rod', () => new T.CylinderGeometry(1, 1, 1, 7, 1, true))
    add(
      axis,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      len,
      r,
      c,
      kind,
      Math.acos(y / len),
      Math.atan2(x, z),
    )
  }
  function profile(x, y, z, style, points, c = brass, kind = 1, r = 1, h = 1, segments = 12) {
    const g = stock(
      style,
      () =>
        new T.LatheGeometry(
          points.map(([x, y]) => new T.Vector2(x, y)),
          segments,
        ),
    )
    add(g, x, y, z, r, h, r, c, kind)
  }
  // Double-sided pleats. Keep the indexing and dimensions stable between the
  // browser and the offline baker. Edge ribbons hide the raw cut of the drape.
  function drape(name, x, y, z, w, h, d, cloth, shape, rot = 0, columns = 20, rows = 6) {
    const g = stock(name, () => {
      const a = [],
        triangles = []
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= columns; i++) {
          a.push(...shape(i / columns, j / rows))
          if (i < columns && j < rows) {
            const a = j * (columns + 1) + i,
              b = a + columns + 1
            triangles.push(a, a + 1, b + 1, a, b + 1, b)
          }
        }
      const m = new T.BufferGeometry()
      m.setAttribute('position', new T.Float32BufferAttribute(a, 3))
      m.setIndex(triangles)
      m.computeVertexNormals()
      const n = m.attributes.normal.array
      const count = a.length / 3
      m.setAttribute('position', new T.Float32BufferAttribute([...a, ...a], 3))
      m.setAttribute('normal', new T.Float32BufferAttribute([...n, ...n.map((v) => -v)], 3))
      m.setIndex([...triangles, ...triangles.map((i) => i + count).reverse()])
      return m
    })
    add(g, x, y, z, w, h, d, cloth, 4, 0, rot)
  }
  function ribbon(x, y, z, kind, height, depth, c, curve, pieces = 12) {
    let [u, v] = curve(0)
    for (let i = 1; i <= pieces; i++) {
      const [a, b] = curve(i / pieces)
      box(
        x + (a + u) / 2,
        y + (b + v) / 2,
        z,
        Math.hypot(a - u, b - v) + 0.006,
        height,
        depth,
        c,
        kind,
        Math.atan2(b - v, a - u),
      )
      u = a
      v = b
    }
  }
  function orb(x, y, z, r, col = 0xffdea2) {
    const lantern = stock('orb', () => new T.SphereGeometry(1, 12, 8))
    add(lantern, x, y, z, r, r * 1.05, r, col, 3)
    cyl(x, y + r, z, r * 0.47, 0.055, brass, 1, 10, 0.85)
    glow(x, y, z + r * 0.9, r * 7.15, 0xf7ad5a, 0.36)
  }
  function pendant(x, z, top, low, r) {
    rod([x, top, z], [x, low, z], 0.027, bronze)
    cyl(x, top - 0.046, z, 0.178, 0.098, bronze, 1, 12, 1.66)
    orb(x, low, z, r)
    for (const j of [-1, 0, 1])
      cyl(x, low + r * j * 0.39, z, r * (j ? 0.945 : 1.011), 0.035, brass, 1, 18)
    cyl(x, low - r, z, r * 0.32, 0.121, brass, 1, 10, 1.6)
  }
  return { ...k, art, timber, metal, rod, profile, drape, ribbon, orb, pendant }
}
function singleBay(id, k, side, wall) {
  const { box, timber, metal, art, decal, lamp, glow, rod } = k
  const x = side * 6.36,
    z = -11.52
  const sleep = id === 'dorm',
    cook = id === 'kitchen'
  const stove = id === 'home' && wall === 1 && side === -1
  const bed = sleep && wall % 2 === 0
  const body = sleep ? 0x304659 : cook ? 0x697c69 : 0x805843
  const trim = sleep ? 0x282328 : cook ? 0x533426 : 0x5f2c1d
  const plaster = sleep ? 0x4b6071 : cook ? 0xd9c99f : 0xa5906b
  // Plinth, wainscot, picture rail, cornice and plaster above.
  const middle = side * 7.22
  timber(middle, 2.73, z, 9.52, 5.46, 0.409, trim)
  box(middle, 2.675, z + 0.241, 9.49, 5.21, 0.09, body, 4)
  for (const [h, w, d, c] of [
    [0.148, 0.26, 0.243, trim],
    [1.004, 0.112, 0.284, trim],
    [4.626, 0.08, 0.221, trim],
    [4.79, 0.183, 0.362, trim],
    [5.156, 0.09, 0.438, trim],
  ])
    timber(middle, h, z + 0.34, 9.48, w, d, c)
  for (const h of [0.315, 1.11, 4.527, 4.919]) metal(middle, h, z + 0.467, 9.47, 0.028, 0.064, brass)
  for (let j = 0; j < 8; j++) {
    const u = side * (3.104 + 1.135 * j)
    box(u, 0.646, z + 0.322, 1.004, 0.479, 0.071, plaster, 4)
    timber(u, 0.645, z + 0.373, 0.944, 0.412, 0.037, trim)
    if (sleep) metal(u, 0.648, z + 0.41, 0.132, 0.132, 0.04, bronze, pi / 4)
  }
  for (let j of [2.581, 4.034, 8.696, 10.075, 11.247]) {
    timber(side * j, 2.586, z + 0.372, 0.148, 4.765, 0.217, trim)
    metal(side * j, 2.743, z + 0.488, 0.037, 3.337, 0.04)
    for (const h of [1.292, 4.375]) timber(j * side, h, z + 0.432, 0.269, 0.116, 0.25, trim)
  }
  for (let j of [3.247, 9.379, 10.65]) {
    box(side * j, 2.825, -11.213, 1.021, 3.183, 0.089, plaster, 4)
    for (const sign of both) metal(side * j + sign * 0.465, 2.825, -11.149, 0.023, 3.071, 0.046, bronze)
  }
  if (!bed && !stove) {
    timber(x, 2.823, -11.182, 4.39, 3.311, 0.229, trim)
    // A warm backing remains visible while the local stained glass loads.
    box(x, 2.813, -11.055, 4.062, 2.96, 0.051, sleep ? 0x759bad : cook ? 0xcabe8e : 0xf4bf7f, 3)
    decal(art(sleep ? 'dusk' : cook ? 'thyme' : 'honey'), x, 2.814, -11.022, 4.054, 2.937)
    for (const j of both) {
      timber(x + j * 2.087, 2.821, -10.989, 0.136, 3.173, 0.167, trim)
      metal(x + j * 2.021, 2.812, -10.964, 0.037, 2.981, 0.096)
      timber(x, 2.82 + j * 1.542, -10.976, 4.214, 0.126, 0.185, trim)
      for (const n of [1.02, 1.578]) {
        timber(x + j * n, 2.815, -10.951, 0.051, 2.942, 0.128, trim)
        metal(x + j * n, 2.815, -10.883, 0.023, 2.942, 0.018, bronze)
      }
    }
    timber(x, 3.932, -10.967, 4.054, 0.072, 0.162, trim)
    timber(x, 1.21, -10.965, 4.57, 0.161, 0.626, trim)
    metal(x, 1.259, -10.642, 4.593, 0.038, 0.049, brass)
    glow(x, 2.983, -10.778, 6, sleep ? 0x87bcf5 : 0xffb65f, sleep ? 0.287 : 0.228)
  }
  if (!sleep) for (const j of [3.164, 9.389]) lamp(side * j, 2.789, -10.831, 0.777)
  if (sleep && !bed) {
    for (const j of [3.164, 9.389]) {
      const u = side * j
      rod([u, 2.456, -11.176], [u, 2.456, -10.771], 0.046)
      k.orb(u, 2.72, -10.771, 0.234, 0xffd692)
      for (const h of [2.46, 2.94]) metal(u, h, -10.777, 0.33, 0.062, 0.332)
    }
  }
}
function fern(k, x, y, z, s = 1) {
  const { profile, cyl, add, T } = k
  profile(
    x,
    y,
    z,
    'urn',
    [
      [0, 0],
      [0.33, 0],
      [0.28, 0.09],
      [0.236, 0.14],
      [0.186, 0.244],
      [0.213, 0.317],
      [0.483, 0.523],
      [0.501, 0.718],
      [0.559, 0.786],
      [0.554, 0.849],
      [0.452, 0.838],
      [0.411, 0.713],
      [0, 0.682],
    ],
    0x275453,
    1,
    s,
    s,
    16,
  )
  for (const [r, h] of [
    [0.329, 0.032],
    [0.498, 0.67],
    [0.521, 0.75],
    [0.565, 0.818],
  ])
    cyl(x, y + h * s, z, r * s, 0.034 * s, brass, 1, 16)
  cyl(x, y + 0.769 * s, z, 0.45 * s, 0.016, ebony, 2, 16)
  // Folded leaves, ordered around each stem. Even small plants have a true
  // silhouette from both the walkway and the sides of the table.
  const leaf = stock('plume', () => {
    const g = new T.BufferGeometry(),
      points = [],
      indices = []
    for (let n = 0; n <= 6; n++) {
      const t = n / 6,
        r = Math.sin(t * pi) * 0.15 + 0.004
      for (let i = -1; i <= 1; i++)
        points.push(i * r, 1.41 * t - 0.74 * t * t + (i ? 0 : r * 0.35), -t * t)
      for (let j = 0; j < 2 && n < 6; j++) {
        const v = n * 3 + j
        indices.push(v, v + 1, v + 3, v + 3, v + 1, v + 4)
      }
    }
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const n = g.attributes.normal.array
    g.setAttribute('position', new T.Float32BufferAttribute([...points, ...points], 3))
    g.setAttribute('normal', new T.Float32BufferAttribute([...n, ...n.map((v) => -v)], 3))
    g.setIndex(indices.concat(indices.map((i) => i + points.length / 3).reverse()))
    return g
  })
  for (let i = 0; i < 17; i++) {
    const rank = (i % 5) / 4
    add(
      leaf,
      x,
      y + 0.764 * s,
      z,
      s * (0.8 + 0.3 * rank),
      s * (0.67 + rank * 1.031),
      s * (0.93 - 0.56 * rank),
      [0x3d6338, 0x2e583d, 0x789343, 0x376a48, 0x6d9047][i % 5],
      4,
      (i % 3) * 0.228 - 0.32,
      i * 2.402,
    )
  }
}
function salon(k) {
  const { box, cyl, ball, timber, metal, rod, pendant, decal, tex, place, reset, glow, shadow } = k
  // A tiled stove framed by a carved mantel. The flue sits within the west
  // wall and clear of the opening to the arena.
  place(0, 0, pi / 2)
  const x = -5.606,
    z = -10.82
  timber(x, 2.452, z - 0.137, 4.242, 4.827, 0.481, 0x43271c)
  box(x, 2.406, z + 0.137, 3.879, 4.416, 0.163, 0x16463f, 4)
  for (let j = -4; j <= 4; j++) metal(x + j * 0.425, 3.355, z + 0.238, 0.028, 2.412, 0.049, bronze)
  for (let i = 0; i < 4; i++) metal(x, 2.411 + 0.578 * i, z + 0.242, 3.851, 0.036, 0.048, bronze)
  for (const [h, w, t, d, c] of [
    [0.077, 4.388, 0.154, 1.28, 0x3b2822],
    [0.181, 4.159, 0.061, 1.209, brass],
    [1.886, 4.287, 0.106, 0.614, brass],
    [2.04, 4.513, 0.225, 0.766, walnut],
    [2.179, 4.604, 0.068, 0.816, brass],
    [4.591, 4.185, 0.09, 0.51, brass],
    [4.681, 4.351, 0.198, 0.523, walnut],
  ])
    box(x, h, z + 0.289, w, t, d, c, c === brass ? 1 : 2)
  for (const j of both) {
    const u = x + j * 1.492
    timber(u, 1.037, z + 0.214, 0.721, 1.77, 0.674, 0x451e14)
    for (let i = -2; i < 3; i++) timber(u + i * 0.114, 1.035, z + 0.558, 0.054, 1.52, 0.092, 0x9f5938)
    for (let h of [0.279, 0.42, 1.639, 1.812]) metal(u, h, z + 0.33, 0.793, 0.089, 0.629)
    const base = 2.243
    for (let i = 0; i < 3; i++) {
      const v = x + j * (1.142 + i * 0.245),
        h = 0.281 + ((j + i + 3) % 3) * 0.153
      cyl(v, base, z + 0.475, 0.123, 0.057, brass)
      cyl(v, base + h * 0.5, z + 0.475, 0.077, h, ivory, 4, 9)
      ball(v, base + h + 0.055, z + 0.475, 0.031, 0xffd674, 3, 2.05)
      glow(v, base + h + 0.048, z + 0.436, 0.587, 0xffb442, 0.574)
    }
  }
  // Brass bezel and a separate, raised key surround this mantel clock.
  cyl(x, 3.411, z + 0.343, 1.09, 0.194, ebony, 2, 40, 1, pi / 2)
  cyl(x, 3.411, z + 0.467, 1.055, 0.124, brass, 1, 40, 1, pi / 2)
  cyl(x, 3.411, z + 0.562, 0.978, 0.108, ebony, 2, 40, 1, pi / 2)
  decal(tex.clock, x, 3.411, z + 0.623, 1.881, 1.881)
  const tick = (a, l, r) =>
    metal(x + l * 0.5 * Math.cos(a), 3.411 + l * 0.5 * Math.sin(a), z + 0.649, l, r, 0.035, 0xffdd9f, a)
  tick(2.32, 0.534, 0.066)
  tick(0.589, 0.732, 0.036)
  cyl(x, 3.411, z + 0.68, 0.063, 0.056, gold, 1, 12, 1, pi / 2)
  box(x, 1.036, z + 0.264, 2.301, 1.618, 0.055, 0x161617, 4)
  for (const j of both) metal(x + j * 1.086, 1.042, z + 0.389, 0.087, 1.641, 0.197, bronze)
  metal(x, 1.804, z + 0.426, 2.208, 0.076, 0.203, bronze)
  for (let j = -5; j <= 5; j++) {
    const u = x + j * 0.162
    const h = 0.379 + 0.079 * ((j + 7) % 4)
    cyl(u, 0.327 + h * 0.37, z + 0.385, 0.13, h, 0xc23f15, 3, 6, 0.21, 0, j % 2 ? 0.277 : -0.3)
    cyl(u, 0.327 + h * 0.29, z + 0.431, 0.09, h * 0.78, 0xff941f, 3, 6, 0.16, 0, j % 2 ? 0.23 : -0.28)
  }
  for (let j = 0; j < 3; j++)
    rod(
      [x - 0.854, 0.273 + j * 0.06, z + 0.504 - j * 0.126],
      [x + 0.769, 0.495 - j * 0.095, z + 0.502 - j * 0.157],
      0.102,
      0x321b14,
      2,
    )
  for (let j = -4; j <= 4; j++) metal(x + j * 0.228, 0.452, z + 0.764, 0.038, 0.477, 0.048, iron)
  for (let h of [0.249, 0.479]) metal(x, h, z + 0.766, 2.172, 0.078, 0.072, iron)
  glow(x, 0.68, z + 0.848, 3.712, 0xff6a19, 0.63)
  glow(x, 0.563, z + 0.881, 1.272, 0xff9d3b, 0.48)
  for (let j of both) fern(k, x + j * 2.812, 0, -10.113, 1.179)
  // The second clue now has a chamfered brass-lined podium in front of the
  // north window. The live plate stays in world.js at its original coordinates.
  reset()
  for (const j of both) {
    timber(6 + j * 0.887, 0.72, -10.651, 0.159, 1.439, 0.355)
    metal(6 + j * 0.887, 0.314, -10.65, 0.206, 0.102, 0.427)
    rod([6 + j * 0.89, 1.576, -10.691], [6 + j * 0.89, 1.576, -10.348], 0.026)
  }
  timber(6, 1.246, -10.594, 2.769, 0.151, 0.724)
  metal(6, 1.63, -10.322, 2.334, 0.555, 0.074)
  timber(6, 1.63, -10.253, 2.247, 0.478, 0.111, ebony)
  // Recessed ceiling coffers. Large lanterns sit on the north/south beam axes.
  // A wider central bay leaves the lettering over each threshold clear.
  for (let i = -3; i <= 2; i++) {
    const p = 3.76 * (i + 0.5)
    timber(p, 5.254, 0, 0.224, 0.332, 22.73)
    metal(p, 5.081, 0, 0.248, 0.034, 22.723)
    timber(0, 5.209, p, 22.738, 0.303, 0.232)
    metal(0, 5.036, p, 22.721, 0.045, 0.258)
  }
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) {
      const u = 3.76 * x,
        v = 3.76 * z
      box(u, 5.361, v, 3.417, 0.039, 3.417, 0x647463, 4)
      for (let s of both) {
        timber(u + s * 1.633, 5.298, v, 0.118, 0.117, 3.35, 0x995c38)
        timber(u, 5.291, v + s * 1.633, 3.354, 0.114, 0.118, 0x995c38)
      }
    }
  for (let i of both) for (let j of both) pendant(i * 5.64, j * 5.64, 5.19, 3.902, 0.328)
  decal(tex.carpet, 0, 0.013, 0, 5.147, 5.147, -pi / 2, 0xd5cbb2)
  decal(k.art('oriel'), 0, 0.019, 0, 3.39, 3.39, -pi / 2, 0xb59575)
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    rod([0, 4.775, 0], [1.723 * Math.sin(a), 4.252, 1.723 * Math.cos(a)], 0.037)
    pendant(1.723 * Math.sin(a), 1.723 * Math.cos(a), 4.275, 3.776, 0.29)
  }
  cyl(0, 4.846, 0, 0.177, 1.217, brass, 1, 12)
  cyl(0, 4.227, 0, 0.419, 0.202, brass, 1, 12)
  // Open folio, deck and two markers between the tea cups.
  place(-6, 5.6)
  for (let j of both) {
    box(0.131 + j * 0.205, 0.703, -0.535, 0.409, 0.046, 0.452, ivory, 4, j * 0.037)
    timber(0.131 + j * 0.215, 0.682, -0.531, 0.428, 0.014, 0.478, mahogany)
    for (let q = 0; q < 5; q++)
      box(
        0.13 + j * 0.204,
        0.736,
        -0.668 + q * 0.052,
        0.294 + (q % 2) * 0.035,
        0.009,
        0.014,
        bronze,
        2,
        j * 0.037,
      )
  }
  for (let i = 0; i < 3; i++) {
    box(-1.025, 0.687 + i * 0.01, 0.147 + i * 0.123, 0.278, 0.012, 0.191, ivory, 4, 0, 0.08 * i - 0.24)
    box(
      -1.025,
      0.696 + i * 0.01,
      0.147 + i * 0.123,
      0.051,
      0.007,
      0.051,
      i === 1 ? jade : mahogany,
      4,
      0,
      pi / 4,
    )
  }
  for (let i of both) cyl(1.167, 0.691, 0.136 * i, 0.074, 0.034, i < 0 ? brass : jade, 1, 12)
  shadow(0, 0.677, -0.495, 1.479, 0.982, 0.373)
}
// Two beds share a canopy but differ in bedding, leather and luggage. Each
// alcove is deep enough for a chest at the foot and a table between the beds.
function sleepingQuarters(k) {
  const {
    box,
    metal,
    timber,
    cushion,
    cyl,
    ball,
    place,
    reset,
    decal,
    tex,
    shadeLamp,
    rod,
    shadow,
    drape,
    ribbon,
    pendant,
  } = k
  const frame = 0x3c2622,
    navy = 0x1e3547
  const trim = 0xc09259
  const scallop = (u) => Math.sin(pi * u) ** 0.83
  const valance = (u, v) => [
    u - 0.5,
    v - 0.58 * scallop(u) * (1 - v),
    0.068 * Math.sin(37.7 * u - 0.91 * v) + 0.052 * Math.sin(9.42 * u),
  ]
  const hanging = (u, v) => [
    (u - 0.5) * (1 - 0.51 * Math.sin(pi * v)),
    v,
    0.111 * Math.cos(25.133 * u + 2 * v) - 0.024 * Math.sin(11 * v),
  ]
  for (const side of both)
    for (const s of both) {
      const slot = (side > 0 ? 2 : 0) + (s > 0 ? 1 : 0)
      const cloth = [0x28605b, 0x3a4a71, 0x594058, 0x214351][slot]
      place(s * 6.222, side * 8.573, side < 0 ? pi : 0)
      decal(tex.rug, 0, 0.012, -0.012, 6.71, 4.778, -pi / 2, 0xbebdd0)
      // The transom has real depth. The centre of the beam holds the valances.
      timber(0, 2.38, 2.402, 6.477, 4.87, 0.24, navy)
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.901
        box(x, 3.163, 2.214, 0.789, 2.317, 0.101, cloth, 4)
        metal(x, 2.9, 2.158, 0.202, 0.202, 0.057, brass, pi / 4)
        metal(x, 2.9, 2.127, 0.141, 0.141, 0.021, navy, pi / 4)
        for (const j of both) metal(x + j * 0.411, 2.971, 2.119, 0.02, 2.805, 0.079, trim)
      }
      timber(0, 4.227, 0.511, 6.645, 0.296, 3.761, frame)
      for (const z of [-1.393, 2.391]) {
        metal(0, 4.18, z, 6.692, 0.073, 0.131)
        metal(0, 4.36, z, 6.748, 0.047, 0.147, trim)
      }
      // Softly sagging transverse cloth. A single strip under each span
      // carries a separate satin braid so it catches stray lamp reflections.
      for (const j of both) {
        const x = j * 1.612
        drape('swag-bedroom', x, 3.722, -1.445, 3.211, 0.467, 0.88, cloth, valance, 0, 24, 4)
        ribbon(
          x,
          3.718,
          -1.526,
          1,
          0.046,
          0.035,
          trim,
          (t) => [(t - 0.5) * 3.211, -0.273 * scallop(t)],
          14,
        )
        for (const z of [-1.316, 2.037]) {
          const a = j * 3.081
          cyl(a, 2.147, z, 0.095, 4.294, frame, 2, 10)
          for (const h of [0.178, 0.437, 2.171, 3.988, 4.232]) cyl(a, h, z, 0.143, 0.096, brass, 1, 10)
          ball(a, 4.512, z, 0.146, trim)
        }
        metal(j * 3.067, 4.031, 0.351, 0.126, 0.123, 3.472)
        drape('fold-bedroom', j * 3.066, 0.056, -1.386, 0.781, 4.116, 1.327, cloth, hanging, 0, 18, 5)
        // A cord, tassel and turned finial mark the tie half way up.
        for (const h of [1.805, 1.854]) metal(j * 3.057, h, -1.54, 0.494, 0.038, 0.079, trim, -j * 0.19)
        rod([j * 2.905, 1.857, -1.566], [j * 2.812, 1.556, -1.596], 0.016, trim)
        ball(j * 2.811, 1.544, -1.595, 0.049, trim)
        cyl(j * 2.813, 1.421, -1.595, 0.068, 0.186, brass, 1, 7, 0.42)
        // Arch-shaped upholstered headboard and independent bedlinen.
        const wood = slot % 2 ? mahogany : frame
        const velvet = j === side ? 0x825738 : 0x75614b
        shadow(x, 0.02, 0.321, 4.61, 5.941)
        timber(x, 0.253, 0.468, 2.33, 0.442, 2.957, wood)
        metal(x, 0.165, 0.468, 2.357, 0.033, 2.969, trim)
        timber(x, 1.069, 1.992, 2.427, 1.877, 0.18, wood)
        metal(x, 2.017, 1.993, 2.436, 0.057, 0.199)
        for (let f = -2; f <= 2; f++) {
          const t = 1.017 - 0.048 * f * f
          cushion(x + f * 0.436, 1.408, 1.808, 0.43, t, 0.22, velvet)
          metal(x + 0.436 * f, 1.421, 1.683, 0.048, 0.048, 0.029, brass, pi * 0.25)
        }
        cushion(x, 0.591, 0.434, 2.299, 0.306, 2.943, 0xd4b99a)
        cushion(x, 0.801, 0.136, 2.341, 0.217, 2.392, 0xf7ead6)
        cushion(x, 0.916, 0.965, 2.334, 0.132, 0.416, 0xe8ccb2)
        for (const f of both)
          cushion(x + 0.497 * f, 0.952, 1.399, 0.941, 0.323, 0.627, 0xffefda, -0.29, f * 0.067)
        const throwZ = -0.554 + 0.032 * (slot + j)
        cushion(x, 0.922, throwZ, 2.422, 0.115, 0.679, cloth)
        for (let f of both) {
          box(x, 0.981, throwZ + f * 0.267, 2.207, 0.009, 0.027, 0xe7c790, 4)
          cushion(x + 1.165 * f, 0.683, throwZ, 0.103, 0.44, 0.691, cloth)
        }
        // A travelling trunk or two folded towels.
        const leather = slot % 2 && j === 1 ? 0x524034 : slot < 2 ? 0x76371e : 0x29403b
        const lz = -1.605
        if (!(j === side && slot % 3 === 0)) {
          shadow(x, 0.026, lz, 3.285, 1.849)
          timber(x, 0.279, lz, 1.362, 0.468, 0.637, leather)
          cushion(x, 0.536, lz, 1.392, 0.182, 0.671, leather)
          metal(x, 0.458, lz, 1.393, 0.041, 0.666, bronze)
          for (const sign of both) {
            const u = x + 0.411 * sign
            metal(u, 0.329, lz, 0.112, 0.587, 0.686, bronze)
            metal(u, 0.405, lz - 0.349, 0.079, 0.076, 0.029, trim)
            metal(x + sign * 0.657, 0.284, lz - 0.307, 0.067, 0.462, 0.057, bronze)
            for (const y of [0.138, 0.499])
              metal(x + sign * 0.651, y, lz - 0.309, 0.102, 0.113, 0.088, trim)
          }
          metal(x, 0.441, lz - 0.355, 0.192, 0.179, 0.041, trim)
          metal(x, 0.427, lz - 0.379, 0.027, 0.076, 0.021, ebony)
          metal(x, 0.228, lz - 0.382, 0.311, 0.059, 0.108, bronze)
        } else {
          for (let n = 0; n < 2; n++)
            cushion(x - 0.237, 0.997 + n * 0.116, -0.544, 0.659, 0.114, 0.435, ivory)
        }
      }
      timber(0, 0.441, 1.262, 0.777, 0.882, 1.051, walnut)
      for (let h of [0.26, 0.622]) {
        timber(0, h, 0.729, 0.689, 0.312, 0.067, frame)
        metal(0, h, 0.664, 0.231, 0.044, 0.095, trim)
      }
      shadeLamp(0, 0.894, 1.262, 0.737)
    }
  reset()
  // A shallow rib vault crosses the centre aisle. Its ends spring from the
  // sides of each canopy. Rose and dark-blue lozenges repeat at each apex.
  for (let j = -3; j <= 3; j++) {
    const x = j * 3.136
    place(x, 0, pi / 2)
    const curve = (t) => [(t - 0.5) * 14.475, 1.031 * Math.sin(pi * t)]
    ribbon(0, 4.295, 0, 2, 0.178, 0.223, frame, curve, 16)
    ribbon(0, 4.178, 0, 1, 0.035, 0.239, brass, curve, 16)
    if (j % 2 === 0) {
      pendant(0, 0, 5.276, 3.637, 0.339)
      for (let s of both) pendant(s * 4.633, 0, 4.753, 3.821, 0.235)
    }
  }
  reset()
  for (let j of both) {
    timber(0, 4.279, j * 7.21, 22.131, 0.194, 0.224, frame)
    metal(0, 4.154, j * 7.22, 22.174, 0.049, 0.24)
  }
}
// At supper the polished copper canopy and iron range fill the old blocked
// doorway. The dining aisle stays open along the front edge of the stove.
function refectory(k) {
  const { T, add, box, cyl, metal, timber, ball, place, rod, shadow, glow, profile, sphereG } = k
  const copper = 0xb35d34,
    black = 0x222328,
    sage = 0x426653,
    clay = 0x942711
  function pot(x, y, z, s, body = 0xb96d41) {
    profile(
      x,
      y,
      z,
      'casserole',
      [
        [0, 0],
        [0.21, 0],
        [0.262, 0.058],
        [0.275, 0.296],
        [0.311, 0.328],
        [0.277, 0.35],
        [0.24, 0.331],
        [0.238, 0.282],
        [0, 0.26],
      ],
      body,
      1,
      s,
      s,
    )
    cyl(x, y + 0.356 * s, z, 0.316 * s, 0.045 * s, brass, 1, 14, 0.91)
    cyl(x, y + 0.42 * s, z, 0.26 * s, 0.094 * s, body, 1, 12, 0.32)
    ball(x, y + 0.483 * s, z, 0.058 * s, black, 1, 0.73)
    for (const sign of both)
      metal(
        x + 0.336 * s * sign,
        y + 0.266 * s,
        z,
        0.18 * s,
        0.051 * s,
        0.071 * s,
        bronze,
        sign * 0.183,
      )
  }
  function bowl(x, y, z, s, shade = ivory) {
    profile(
      x,
      y,
      z,
      'bowl',
      [
        [0, 0],
        [0.106, 0],
        [0.17, 0.113],
        [0.226, 0.182],
        [0.237, 0.222],
        [0.218, 0.231],
        [0.157, 0.142],
        [0.112, 0.075],
        [0, 0.072],
      ],
      shade,
      4,
      s,
      s,
      12,
    )
    cyl(x, y + 0.205 * s, z, 0.237 * s, 0.018 * s, brass, 1, 12)
  }
  function bottle(x, y, z, s, shade) {
    profile(
      x,
      y,
      z,
      'jar',
      [
        [0, 0],
        [0.112, 0],
        [0.139, 0.071],
        [0.133, 0.304],
        [0.083, 0.353],
        [0.059, 0.363],
        [0.059, 0.475],
        [0.076, 0.491],
        [0.073, 0.513],
        [0.041, 0.512],
      ],
      shade,
      1,
      s,
      s,
      10,
    )
    cyl(x, y + 0.516 * s, z, 0.053 * s, 0.058 * s, 0xac824d, 2, 9)
    cyl(x, y + 0.196 * s, z, 0.139 * s, 0.142 * s, ivory, 4, 10)
    cyl(x, y + 0.196 * s, z, 0.141 * s, 0.022 * s, copper, 1, 10)
  }
  function rack(u, v, z, scale, shade) {
    metal(u, v, z, 3.809 * scale, 0.067, 0.076, brass)
    for (let j = -2; j <= 2; j++) {
      const x = u + j * 0.757 * scale
      const r = (0.274 + (2 - Math.abs(j)) * 0.051) * scale
      // Loop suspensions support the nose of each pan beneath the rail.
      rod([x, v + 0.026, z - 0.008], [x, v - 0.096, z + 0.086], 0.028, bronze)
      metal(x, v - 0.241, z + 0.077, 0.059, 0.461, 0.059, shade)
      const h = v - 0.397 - r
      cyl(x, h, z + 0.071, r, 0.173 * scale, shade, 1, 16, 0.862, pi / 2)
      cyl(x, h, z + 0.152 * scale, r * 0.8, 0.043 * scale, j % 2 ? brass : shade, 1, 16, 1, pi / 2)
      cyl(x, h, z + 0.172 * scale, r * 0.633, 0.039 * scale, shade, 1, 16, 1, pi / 2)
    }
  }
  // Timber hammer beams with gold ties catch the light from the tall windows.
  for (let i of [-2, -1, 0, 1, 2]) {
    const v = i * 4.616
    timber(0, 5.016, v, 22.274, 0.37, 0.256, 0x572a1c)
    metal(0, 4.816, v, 22.142, 0.052, 0.244, bronze)
    for (let j of both) {
      const u = 9.704 * j
      timber(u, 4.385, v, 2.546, 0.252, 0.223, 0x58301f, 0.495 * j)
      metal(u, 4.469, v + 0.028, 2.416, 0.048, 0.262, brass, 0.495 * j)
      metal(u, 5.022, v, 0.151, 0.453, 0.359)
    }
  }
  for (let i = -4; i <= 4; i++) {
    const n = i * 2.275
    timber(n, 5.286, 0, 0.145, 0.233, 22.7)
    metal(n, 5.149, 0, 0.136, 0.039, 22.727, bronze)
  }
  // Position each pendant under a fixed carrier beam. Subtle gaps between
  // rolled edges and reflectors keep the collars visible at table height.
  place(0, 5.8)
  timber(0, 4.545, 0, 10.084, 0.174, 0.134, ebony)
  for (const x of [-4.816, -1.552, 1.552, 4.816]) {
    cyl(x, 4.979, 0, 0.041, 0.971, bronze)
    cyl(x, 5.364, 0, 0.185, 0.086, brass, 1, 12)
    cyl(x, 3.868, 0, 0.032, 1.296, brass)
    profile(
      x,
      2.584,
      0,
      'copperShade',
      [
        [0.51, 0],
        [0.589, 0.063],
        [0.567, 0.164],
        [0.403, 0.252],
        [0.177, 0.543],
        [0.161, 0.672],
        [0.087, 0.782],
        [0.052, 0.781],
      ],
      copper,
      1,
      1,
      1,
      20,
    )
    for (const [r, y] of [
      [0.59, 2.652],
      [0.412, 2.858],
      [0.175, 3.172],
    ])
      cyl(x, y, 0, r, 0.039, brass, 1, 20)
    cyl(x, 2.589, 0, 0.525, 0.063, 0xffecbf, 3, 20)
    ball(x, 2.592, 0, 0.176, 0xffe195, 3, 0.744)
    glow(x, 2.396, 0, 2.381, 0xffb164, 0.448)
  }
  for (const side of both) {
    metal(0, 0.975, side * 0.239, 12.795, 0.01, 0.021, 0xd0a975)
    metal(6.303 * side, 0.843, 0, 0.072, 0.17, 2.034, brass)
  }
  for (let i = -5; i <= 5; i += 2) {
    const seed = (i + 5) / 2
    if (i % 3 === 0) continue
    for (let side of both) {
      const n = seed + (side > 0 ? 1 : 0)
      if (n % 3) {
        for (let j of [-1, 0, 1])
          add(
            sphereG,
            i + 0.123 * j,
            1.094,
            side * 0.609 + j * 0.053,
            0.124,
            0.069,
            0.111,
            [0xc68635, 0xdca453, 0xb65f2f][j + 1],
            4,
            0,
            -0.319 * j,
          )
      } else bowl(i, 1.032, side * 0.59, 0.797, sage)
    }
  }
  for (const x of [-2.047, 2.062]) {
    bowl(x, 0.993, 0, 1.156, ivory)
    shadow(x, 0.991, 0, 0.814, 0.753, 0.835)
    for (let j of [-1, 0, 1]) {
      const seed = j + 1
      ball(
        x + 0.131 * j,
        1.246 + (j === 0 ? 0.083 : 0),
        0.034 * j,
        0.118,
        seed % 2 ? clay : 0xea9e2d,
        4,
      )
      rod([x + 0.132 * j, 1.317, 0], [x + 0.152 * j, 1.444, 0], 0.016, 0x684126, 2)
    }
  }
  // Covered hearth and flanking copper battery.
  place(0, 0, pi)
  box(0, 2.721, -11.271, 5.606, 5.439, 0.414, 0xb49d7c)
  for (const d of both) {
    timber(d * 2.533, 2.17, -10.809, 0.384, 4.332, 1.308, mahogany)
    for (let h of [0.182, 1.179, 2.889, 3.829]) metal(d * 2.535, h, -10.837, 0.469, 0.111, 1.504)
  }
  box(0, 1.822, -10.947, 4.676, 1.763, 0.23, 0x252020)
  for (let j = -6; j <= 6; j++)
    for (let t = 0; t < 4; t++) {
      box(
        j * 0.341,
        1.433 + t * 0.326,
        -10.764,
        0.332,
        0.317,
        0.088,
        ((t + j) & 1) === 1 ? 0x326054 : 0x38685d,
        1,
      )
    }
  box(0, 0.618, -10.487, 4.781, 1.229, 1.669, black, 1)
  metal(0, 1.236, -10.495, 4.886, 0.092, 1.782)
  for (let j = -1; j <= 1; j++) {
    const u = j * 1.549
    metal(u, 0.678, -9.621, 1.434, 0.897, 0.09, copper)
    metal(u, 0.679, -9.555, 1.273, 0.732, 0.099, black)
    for (const d of both) cyl(u + d * 0.439, 1.111, -9.439, 0.068, 0.115, brass, 1, 8, 1, pi / 2)
    metal(u, 0.912, -9.444, 1.027, 0.049, 0.17, brass)
    if (!j) {
      box(u, 0.624, -9.495, 1.074, 0.382, 0.038, 0x9e2e0d, 3)
      for (let s = -4; s <= 4; s++) {
        metal(u + 0.109 * s, 0.624, -9.464, 0.047, 0.389, 0.042, black)
        box(u + 0.106 * s, 0.522, -9.489, 0.079, 0.144, 0.032, 0xef7821, 3)
      }
      glow(u, 0.622, -9.329, 1.284, 0xff9b34, 0.359)
    }
    cyl(u, 1.311, -10.233, 0.459, 0.064, black, 1, 16)
    pot(u, 1.347, -10.115, j === 0 ? 1.34 : 1.114, j < 0 ? bronze : copper)
  }
  rack(0, 2.748, -10.624, 0.669, copper)
  for (const s of both) rod([s * 1.074, 2.748, -10.625], [s * 1.074, 2.88, -10.623], 0.028)
  // A low-poly ruled frustum keeps the vent rectangular at the collar.
  const hood = stock('copperhood', () => {
    const g = new T.CylinderGeometry(0.862, 1, 1, 4, 1, false, pi / 4)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0
      p.setX(i, Math.sign(p.getX(i)) * (top ? 1.488 : 2.744))
      p.setZ(i, Math.sign(p.getZ(i)) * (top ? 0.49 : 0.83) + (top ? -0.343 : 0))
    }
    g.computeVertexNormals()
    return g
  })
  add(hood, 0, 3.654, -10.387, 1, 1.422, 1, copper, 1)
  for (let [h, w, d] of [
    [2.831, 5.676, 1.859],
    [2.969, 5.553, 1.779],
    [4.355, 3.095, 1.047],
  ])
    metal(0, h, h < 4 ? -10.381 : -10.738, w, 0.134, d, brass)
  box(0, 4.904, -10.744, 3.051, 1.047, 1, copper, 1)
  for (let i = -3; i <= 3; i++)
    rod([i * 0.794, 2.959, -9.54], [i * 0.421, 4.381, -10.224], 0.027, brass)
  for (let i = -7; i <= 7; i++) ball(i * 0.337, 2.951, -9.462, 0.048, bronze)
  // Side counters and small crockery groups alternate with hanging pots.
  for (let w = 0; w < 4; w++) {
    place(0, 0, (w * pi) / 2)
    for (const s of both) {
      const x = s * 6.21
      if (w === 0) {
        for (let j = 0; j < 4; j++) {
          const u = s * (3.733 + j * 0.605)
          bottle(u, 1.411, -10.493, 0.953 + j * 0.171, [jade, clay, 0x204b36, bronze][j])
        }
        pot(s * 6.112, 1.411, -10.384, 0.852)
        bowl(s * 8.512, 1.411, -10.122, 1.125, ivory)
        for (let j = 0; j < 6; j++) {
          const u = s * (3.514 + j)
          timber(u, 0.638, -9.422, 0.763, 0.777, 0.061, mahogany)
          metal(u, 0.62, -9.391, 0.568, 0.057, 0.043, brass)
        }
        continue
      }
      box(x, 0.678, -10.571, 6.623, 1.342, 1.528, 0x40251e, 2)
      box(x, 1.341, -10.56, 6.738, 0.147, 1.713, ivory, 4)
      metal(x, 1.222, -9.798, 6.634, 0.056, 0.063, copper)
      for (let j = -2; j <= 2; j++) {
        const u = x + j * 1.281
        timber(u, 0.675, -9.808, 1.258, 1.019, 0.179, mahogany)
        box(u, 0.673, -9.705, 1.011, 0.721, 0.066, j % 2 ? sage : 0x3c5a44, 4)
        metal(u, 0.978, -9.652, 0.383, 0.049, 0.107)
      }
      for (const j of both) {
        const u = x + j * 2.832
        if (w === 2) {
          profile(
            u,
            1.418,
            -10.524,
            'storage',
            [
              [0, 0],
              [0.247, 0],
              [0.346, 0.183],
              [0.357, 0.477],
              [0.266, 0.636],
              [0.244, 0.749],
              [0.166, 0.807],
              [0.126, 0.851],
            ],
            s < 0 ? ivory : sage,
            4,
            1,
            1,
          )
          cyl(u, 2.233, -10.524, 0.234, 0.073, brass, 1, 10)
        } else {
          for (let n = 0; n < 3; n++)
            cyl(u, 1.452 + n * 0.067, -10.437, 0.347, 0.058, ivory, 4, 12, 0.841)
        }
      }
      if (w === 2) {
        rack(x, 3.398, -10.326, 1.172, copper)
        for (const j of both)
          rod([x + 1.926 * j, 3.388, -10.323], [x + 1.926 * j, 3.388, -11.109], 0.024, bronze)
        for (const j of [-1, 1]) pot(x + j * 0.875, 1.413, -10.491, 1.173, copper)
      } else {
        for (let j of [-1, 0, 1]) {
          if (j % 2) bottle(x + j * 1.5, 1.421, -10.371, 1.208, j > 0 ? copper : jade)
          else bowl(x, 1.411, -10.146, 1.338, jade)
        }
      }
      shadow(x, 0.003, -9.786, 9.464, 2.842, 0.496)
    }
  }
}
// Keep the embossed films on the near spines independent of the actual
// geometry. The wood, leather and paper remain low cost during a turn.
function books(k, x, y, row, side, wall) {
  const { box, decal, art } = k
  const gilding = art('spine')
  const colours = [
    0x964329, 0x22524a, 0x8f6237, 0x40304a, 0x914e35, 0x24374a, 0x682e2a, 0x654431, 0x506140,
  ]
  let seed = (row + 1) * 479 + (side + 2) * 433 + (wall + 1) * 917 + Math.round((x + 10) * 217)
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const cluster = Math.abs(Math.round(x * 10) + wall + row)
  const edge = x - 1.292
  // A small horizontal stack breaks the otherwise vertical rhythm.
  const stack = cluster % 7 === 0
  if (stack) {
    for (let i = 0; i < 3; i++) {
      const width = 0.478 + 0.054 * rnd()
      box(
        edge + 0.31,
        y + 0.088 + i * 0.171,
        -10.681,
        width,
        0.158,
        0.583,
        colours[(i + cluster) % 9],
        4,
        0,
        rnd() * 0.117,
      )
    }
  }
  const count = stack ? 11 : 15
  const widths = Array.from({ length: count }, () => 0.9 + rnd() * 0.617)
  const unit = (stack ? 1.976 : 2.592) / widths.reduce((a, b) => a + b, 0)
  let u = edge + (stack ? 0.616 : 0)
  let shade = 0,
    height = 0
  for (let j = 0; j < count; j++) {
    if (!j || rnd() < 0.44) {
      shade = colours[Math.floor(rnd() * colours.length)]
      height = 0.38 + rnd() * 0.235
    }
    const w = widths[j] * unit,
      h = height + 0.031 * rnd()
    const z = -10.789 + rnd() * 0.071
    const a = u + w / 2
    box(a, y + h / 2, z, 0.988 * w, h, 0.616, shade, 4)
    decal(gilding, a, y + h / 2, z + 0.313, w * 0.968, h * 0.964, 0, 0xe6c195, 0.896)
    u += w
  }
}
function readingRoom(k) {
  const {
    box,
    metal,
    timber,
    rod,
    cyl,
    add,
    art,
    decal,
    glow,
    place,
    reset,
    ribbon,
    T,
    profile,
    drape,
  } = k
  reset()
  decal(art('runner'), 0, 0.018, 0, 3.832, 21.771, -pi / 2, 0xd4caba)
  for (const t of both) {
    for (let j = -1; j <= 1; j++) metal(t * 2.014, 0.005, 7.277 * j, 0.041, 0.009, 7.259, bronze)
  }
  // A sprung timber vault lands on the gallery piers. Separate planed
  // edges catch the key light even when viewed from the doorway.
  const pier = [2.596, 9.687, 10.209]
  for (let i = 0; i < 4; i++) {
    place(0, 0, (i * pi) / 2)
    const arch = (t) => [5.237 * (t - 0.5), 1.676 * Math.sin(pi * t)]
    ribbon(0, 5.6, -9.707, 2, 0.238, 0.317, mahogany, arch, 18)
    ribbon(0, 5.441, -9.593, 1, 0.053, 0.227, brass, arch, 18)
    for (const d of both) {
      const u = 6.437 * d
      timber(u, 7.56, -9.611, 7.785, 0.227, 0.614, 0x543029)
      metal(u, 7.361, -9.518, 7.774, 0.039, 0.397, brass)
      box(u, 7.302, -9.728, 7.609, 0.042, 0.087, 0xc68249, 3)
      // A matte shade and a lower warm strip give depth beyond the gallery.
      box(u, 3.787, -9.743, 7.367, 0.031, 0.071, 0xe5ad69, 3)
      const top = (t) => [(t - 0.5) * 7.47, 1.228 * Math.sin(pi * t)]
      ribbon(u, 6.093, -9.698, 2, 0.131, 0.223, 0x834129, top, 20)
      ribbon(u, 5.956, -9.605, 1, 0.061, 0.143, gold, top, 20)
    }
  }
  // The glass spans a shallow drum, suspended from a warm, stepped rim.
  // Each fan meets the corresponding cast post. Duplicate corners are skipped.
  reset()
  for (let j = 0; j < 4; j++) {
    place(0, 0, (j * pi) / 2)
    drape(
      'gallery-arch',
      0,
      0,
      0,
      1,
      1,
      1,
      0xb39161,
      (u, t) => {
        const a = ((u - 0.5) * pi) / 2
        const edge = 9.673 / Math.cos(a)
        const r = 4.125 + (edge - 4.125) * t
        const x = Math.abs(Math.tan(a) * 9.673)
        const rise =
          x < 2.604
            ? 1.978 * Math.cos((pi * x) / (2 * 2.604))
            : 1.819 * Math.sin(((x - 2.604) * pi) / 7.371)
        const y = 7.826 - (2.195 - rise) * t * t + 0.028 * Math.sin(u * tau * 18) * t
        return [Math.sin(a) * r, y, -Math.cos(a) * r]
      },
      0,
      32,
      6,
    )
    for (let index = 0; index < 6; index++) {
      const x = [-pier[0], pier[0], pier[2], 0, 6.419, -6.419][index]
      const angle = (j * pi) / 2 - Math.atan2(x, pier[1])
      const r = Math.hypot(x, pier[1])
      const descent = index < 3 ? 2.363 : 0.423
      place(0, 0, angle)
      const curve = (t) => [0, 7.685 - descent * t * t, -4.143 - (r - 4.143) * t]
      for (let m = 0; m < 8; m++) {
        const a = curve(m / 8),
          b = curve((m + 1) / 8)
        rod(a, b, index === 2 ? 0.174 : 0.123, index < 3 ? 0x86512e : 0x5f291c, 2)
        rod([0, a[1] - 0.12, a[2]], [0, b[1] - 0.12, b[2]], 0.037, gold)
      }
    }
  }
  reset()
  for (const [r, y, c] of [
    [4.391, 7.631, walnut],
    [4.231, 7.419, brass],
    [4.103, 7.281, walnut],
    [3.921, 7.148, brass],
  ]) {
    const rim = stock('rose-rim', () => new T.CylinderGeometry(1, 1, 1, 64, 1, true))
    add(rim, 0, y, 0, r, 0.218, r, c, c === brass ? 1 : 2)
    const ledge = stock('rose-ring', () => new T.RingGeometry(0.933, 1, 64))
    add(ledge, 0, y - 0.107, 0, r, r, r, c, c === brass ? 1 : 2, pi / 2)
  }
  cyl(0, 7.699, 0, 3.904, 0.093, 0x443426, 2, 48)
  decal(art('oriel'), 0, 7.618, 0, 7.723, 7.723, pi / 2)
  for (let j = 0; j < 24; j++) {
    const a = (j * tau) / 24
    place(0, 0, a)
    metal(0, 7.588, -2.315, 0.056, 0.037, 2.942, bronze)
    if (j % 4 === 0) rod([0, 7.162, -3.811], [0, 6.193, -2.118], 0.028)
    metal(0, 7.282, -4.07, 0.154, 0.154, 0.19, 0xd3ac71, pi * 0.25)
  }
  reset()
  // A suspended astronomical instrument frames a luminous hollow globe.
  // Curved ribs and paper meridians cast a recognisable rotating silhouette.
  const band = stock('astrolabe-band', () => new T.TorusGeometry(1, 0.021, 5, 42))
  for (const [r, y, c] of [
    [2.134, 6.189, brass],
    [1.822, 5.774, bronze],
    [1.358, 5.341, brass],
  ]) {
    add(band, 0, y, 0, r, r, r, c, 1, pi / 2)
  }
  for (let i = 0; i < 18; i++) {
    place(0, 0, (i * tau) / 18)
    rod([0, 6.19, -2.133], [0, 5.776, -1.821], 0.025, brass)
    rod([0, 5.776, -1.821], [0, 5.342, -1.358], 0.024, brass)
    if (i % 3 === 0) rod([0, 5.342, -1.358], [0, 5.871, 0], 0.021)
    if (i % 2 === 0) {
      cyl(0, 5.808, -1.968, 0.062, 0.194, 0xffdc9f, 3, 8)
      glow(0, 5.871, -1.938, 1.344, 0xffb664, 0.447)
    }
  }
  reset()
  cyl(0, 6.908, 0, 0.064, 1.574, brass)
  for (let i = 0; i < 3; i++) add(band, 0, 5.458, 0, 1.018, 1.018, 1.018, brass, 1, 0.331, (i * pi) / 3)
  add(band, 0, 5.458, 0, 1.114, 1.114, 1.114, gold, 1, 1.32)
  const paper = stock('reading-globe', () => new T.SphereGeometry(1, 24, 16))
  add(paper, 0, 5.458, 0, 0.711, 0.711, 0.711, 0xe5b675, 3)
  for (let j = -1; j <= 1; j++) {
    const r = j === 0 ? 0.713 : 0.633
    add(band, 0, 5.458 + j * 0.353, 0, r, r, r, bronze, 1, pi / 2)
  }
  glow(0, 5.401, 0.715, 3.141, 0xffba59, 0.351)
  profile(
    0,
    4.136,
    0,
    'reading-terminal',
    [
      [0, 0],
      [0.069, 0.086],
      [0.13, 0.249],
      [0.061, 0.313],
      [0.049, 0.655],
    ],
    brass,
  )
  // Back the numbered plaque in the north bookcase with real brackets.
  timber(6, 1.63, -10.251, 2.293, 0.514, 0.121, ebony)
  metal(6, 1.63, -10.342, 2.351, 0.569, 0.071)
  for (const x of [5.227, 6.773]) metal(x, 1.416, -10.373, 0.069, 0.211, 0.263)
}
// Private Council. The conversation boundary is always a solid, waist-to-lintel
// partition. The upper bronze tracery can be seen from both adjoining booths.
function council(k) {
  const { T, add, box, cyl, timber, metal, rod, shadow, glow, decal, art, reset, place, orb, ribbon } =
    k
  const enamel = 0x185257,
    mahogany = 0x521d22
  const picture = art('iris')
  for (let side of both)
    for (let zone of both) {
      const x = 6 * side,
        z = 2.44 * zone
      place(x, z)
      shadow(0, 0.018, 0, 9.338, 1.673, 0.822)
      box(0, 1.744, 0, 6.861, 3.488, 0.227, 0x2c221e, 2)
      timber(0, 0.496, 0, 6.912, 0.947, 0.263, mahogany)
      for (let h of [0.098, 0.229, 0.919, 3.443, 3.561]) metal(0, h, 0, 6.945, 0.057, 0.309, brass)
      const top = (t) => [(t - 0.5) * 6.853, 0.751 * Math.sin(pi * t)]
      ribbon(0, 3.728, 0, 1, 0.081, 0.254, gold, top, 22)
      ribbon(0, 3.863, 0, 2, 0.113, 0.212, mahogany, top, 22)
      for (let j = -12; j <= 12; j++) {
        const u = (6.811 * j) / 24,
          h = 3.73 + top((j + 12) / 24)[1]
        metal(u, (h + 3.578) / 2, 0, j % 4 ? 0.032 : 0.075, h - 3.574, 0.073, brass)
        if (j % 2 === 0) metal(u, (h + 3.579) / 2, 0, 0.11, 0.11, 0.089, j % 4 ? brass : enamel, pi / 4)
      }
      for (let j = -2; j <= 2; j++) {
        const u = j * 1.281
        box(u, 2.169, 0, 1.219, 2.358, 0.272, enamel, 4)
        for (let d of both) {
          place(x, z, d === 1 ? 0 : pi)
          const ux = u * d
          metal(ux, 2.165, 0.146, 1.194, 2.288, 0.042, bronze)
          if (j % 2 === 0) decal(picture, ux, 2.185, 0.179, 1.14, 2.163)
          else {
            timber(ux, 2.17, 0.182, 1.11, 2.19, 0.084, 0x371e1c)
            const lozenge = (w, c, z) => {
              for (const t of both)
                for (const q of both)
                  metal(
                    ux + (t * w) / 2,
                    2.17 + q * w * 0.885,
                    z,
                    0.032,
                    2.039 * w,
                    0.018,
                    c,
                    t * q * 0.514,
                  )
            }
            lozenge(0.522, brass, 0.227)
            lozenge(0.422, gold, 0.229)
            metal(ux, 2.171, 0.232, 0.373, 0.373, 0.027, brass, pi * 0.25)
            metal(ux, 2.171, 0.253, 0.256, 0.256, 0.036, enamel, pi * 0.25)
            metal(ux, 2.171, 0.28, 0.117, 0.117, 0.023, gold, pi * 0.25)
          }
          timber(ux, 0.562, 0.163, 1.148, 0.509, 0.033, 0x321c1b)
          metal(ux, 0.564, 0.191, 0.287, 0.287, 0.033, brass, pi / 4)
          metal(ux, 0.564, 0.218, 0.197, 0.197, 0.023, enamel, pi / 4)
          for (let s of both) metal(ux + 0.381 * s, 0.563, 0.22, 0.252, 0.033, 0.061, brass)
        }
        place(x, z)
      }
      for (let i = -3; i <= 2; i++) {
        const u = (i + 0.5) * 1.281
        timber(u, 1.975, 0, 0.086, 3.033, 0.328, mahogany)
        metal(u, 1.984, 0, 0.034, 2.914, 0.342, brass)
      }
      for (let d of both) {
        const u = d * 3.376
        timber(u, 2.068, 0, 0.246, 4.136, 0.333, 0x371d19)
        metal(u, 1.968, 0, 0.079, 3.569, 0.346, bronze)
        for (let h of [0.113, 0.319, 0.994, 3.422, 3.782, 4.006]) metal(u, h, 0, 0.312, 0.074, 0.401)
        // Shade, jewel and fretwork. Keep the finials above the route through
        // the middle of the room and off the adjacent game marker.
        cyl(u, 4.164, 0, 0.167, 0.136, bronze, 1, 8, 0.814)
        orb(u, 4.394, 0, 0.201, 0xffda91)
        cyl(u, 4.651, 0, 0.052, 0.123, gold, 1, 6, 0.05)
      }
    }
  reset()
  // Five hanging lamps read as small private islands from the central aisle.
  // At the nearest booth the stepped louvers reveal an opal lower diffuser.
  for (const [x, z] of [
    [0, 0],
    [-5.613, 5.613],
    [5.613, 5.613],
    [-5.613, -5.613],
    [5.613, -5.613],
  ]) {
    place(x, z)
    const scale = x === 0 ? 1.091 : 0.816,
      y = x === 0 ? 5.646 : 5.363
    const fixture = stock(
      'councilShade',
      () => new T.CylinderGeometry(0.762, 1, 1, 12, 1, false, pi / 12),
    )
    cyl(0, 7.689, 0, 1.056, 0.376, 0x413130, 2, 16, 1.314)
    cyl(0, 7.46, 0, 0.936, 0.113, brass, 1, 16)
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6
      rod(
        [Math.sin(a) * 0.651, 7.589, Math.cos(a) * 0.651],
        [Math.sin(a) * 0.854 * scale, y + 0.305, Math.cos(a) * 0.854 * scale],
        0.032,
        bronze,
      )
    }
    add(fixture, 0, y, 0, 1.164 * scale, 0.931, 1.164 * scale, enamel, 1)
    add(fixture, 0, y - 0.31, 0, 1.123 * scale, 0.508, 1.123 * scale, 0xffdaa7, 3)
    for (let j of [-1, 0, 1]) {
      const radius = (1.071 - j * 0.126) * scale
      cyl(0, y + j * 0.365, 0, radius, 0.089, brass, 1, 12)
    }
    cyl(0, y - 0.396, 0, 1.208 * scale, 0.216, mahogany, 2, 24)
    cyl(0, y - 0.494, 0, 1.226 * scale, 0.039, brass, 1, 24)
    cyl(0, y - 0.57, 0, 0.628 * scale, 0.057, bronze, 1, 16)
    orb(0, y - 0.624, 0, 0.177)
    for (let j = 0; j < 12; j++) {
      place(x, z, (j * tau) / 12)
      rod([0, y - 0.448, 1.131 * scale], [0, y + 0.437, 0.867 * scale], 0.029, brass)
      box(0, y, 1.031 * scale, 0.258, 0.258, 0.071, 0xffd597, 3, pi / 4)
    }
    place(x, z)
    glow(0, y - 0.634, 0, 2.972, 0xffac4d, 0.292)
  }
  // A coved gallery traces the booths below. The repeated wood and enamel
  // layers create a perceptible soffit over each privacy screen.
  for (let i = 0; i < 4; i++) {
    place(0, 0, (i * pi) / 2)
    for (let j = 0; j < 3; j++) {
      const r = 7.862 + j * 0.549
      timber(0, 7.608 - j * 0.342, -r, r * 2 + 0.434, 0.389, 0.624, 0x35251d)
      metal(0, 7.411 - j * 0.342, -r, r * 2 + 0.462, 0.041, 0.675)
      box(0, 7.463 - j * 0.342, -r + 0.343, r * 2 + 0.26, 0.046, 0.07, 0xa56431, 3)
    }
    for (let i = -4; i <= 4; i++) metal(1.811 * i, 7.012, -8.058, 0.152, 0.718, 0.165, bronze)
    if (i < 2)
      for (let j of both) {
        const u = j * 2.536
        timber(u, 7.604, 0, 0.271, 0.357, 15.236, mahogany)
        metal(u, 7.392, 0, 0.311, 0.064, 15.216)
      }
  }
}

// The ring of eight chains hangs from a circular curb, carried by four
// crossbeams. Quarter-circle braces sit on the existing 8.7 m pier grid.
// Keep their inner opening clear of the opposing clock faces at y=9.38.
function lantern(k) {
  const { place, reset, box, cyl, ball, profile, metal, timber, ribbon, tex, decal } = k
  reset()
  // A recessed layer of opalescent glass between the sash and the weather roof.
  decal(tex.lantern, 0, 13.71, 0, 10.88, 10.88, pi / 2)
  profile(
    0,
    0,
    0,
    'curb',
    [
      [5.19, 13.82],
      [5.19, 13.34],
      [5.29, 13.27],
      [5.38, 13.27],
      [5.4, 13.18],
      [5.54, 13.11],
      [5.79, 13.11],
      [5.82, 13.23],
      [6.02, 13.26],
      [6.1, 13.42],
      [6.1, 13.83],
    ],
    mahogany,
    2,
    1,
    1,
    72,
  )
  profile(
    0,
    0,
    0,
    'curb-rim',
    [
      [5.47, 13.13],
      [5.54, 13.081],
      [5.69, 13.081],
      [5.71, 13.13],
    ],
    gold,
    1,
    1,
    1,
    72,
  )
  profile(
    0,
    0,
    0,
    'glass-rebate',
    [
      [5.164, 13.56],
      [5.164, 13.32],
      [5.3, 13.239],
      [5.34, 13.35],
    ],
    brass,
    1,
    1,
    1,
    72,
  )
  for (const r of [1.09, 2.47, 4.72]) {
    profile(
      0,
      0,
      0,
      'sash-' + r,
      [
        [r - 0.04, 13.74],
        [r - 0.048, 13.52],
        [r, 13.49],
        [r + 0.05, 13.54],
        [r + 0.04, 13.74],
      ],
      bronze,
      1,
      1,
      1,
      72,
    )
  }
  // Rolled ribs share the angular pitch of the leaded panes.
  for (let i = 0; i < 24; i++) {
    place(0, 0, (i * tau) / 24)
    metal(0, 13.613, 2.846, 0.069, 0.21, 4.745, bronze)
    metal(0, 13.497, 3.57, 0.039, 0.032, 2.054, gold)
    if (i % 3 === 0) {
      // Chandelier eye and shoe. The vertical suspension at r=5.6
      // continues to the tie bar above this fitting.
      cyl(0, 13.053, 5.6, 0.163, 0.112, bronze, 1, 12, 1.25)
      cyl(0, 12.953, 5.6, 0.082, 0.103, brass, 1, 12, 1.35)
    }
  }
  reset()
  profile(
    0,
    0,
    0,
    'boss',
    [
      [0.018, 12.956],
      [0.126, 13.064],
      [0.177, 13.21],
      [0.325, 13.24],
      [0.548, 13.48],
      [0.58, 13.76],
    ],
    brass,
    1,
    1,
    1,
    32,
  )
  ball(0, 12.977, 0, 0.097, 0xffedc7, 3)
  for (let q = 0; q < 4; q++) {
    place(0, 0, (q * pi) / 2)
    const z = -8.7
    // Oak lintel, soffit and brass drip. The posts end inside the tie.
    timber(0, 13.375, z, 17.39, 0.853, 0.772, 0x593827)
    metal(0, 12.96, z, 16.68, 0.093, 0.814, bronze)
    metal(0, 13.039, z + 0.402, 16.71, 0.044, 0.05, gold)
    timber(0, 13.436, z + 0.388, 16.5, 0.418, 0.086, ebony)
    for (const x of [-5.6, -2.8, 0, 2.8, 5.6]) {
      // Joists span from the long beam back to the clerestory.
      timber(x, 13.61, -10.32, 0.197, 0.385, 3.07, mahogany)
      metal(x, 13.414, -9.246, 0.24, 0.071, 0.266)
    }
    // Four principal braces meet the octagonal timber curb.
    timber(0, 13.55, -7.139, 0.362, 0.465, 2.56, walnut)
    metal(0, 13.307, -7.136, 0.414, 0.054, 2.402, brass)
    for (const side of both) {
      const x = side * 8.7
      const brace = (t) => [
        side * (5.41 + Math.cos((t * pi) / 2) * 2.732),
        10.268 + Math.sin((t * pi) / 2) * 2.65,
      ]
      ribbon(0, 0, z, 2, 0.359, 0.562, 0x693924, brace, 10)
      ribbon(0, 0, z + 0.296, 1, 0.099, 0.059, brass, brace, 10)
      // Carved spandrel: the end-grain, not the thin trim, meets the pier.
      if (side > 0) {
        timber(x, 11.65, z, 1.13, 3.18, 1.131, 0x443025)
        for (const [h, r, w] of [
          [10.2, 0.887, 0.153],
          [10.39, 0.76, 0.17],
          [12.92, 0.845, 0.139],
          [13.122, 0.96, 0.15],
        ])
          cyl(x, h, z, r, w, brass, 1, 16)
      }
      // Narrow posts separate the oak panels over the arcade.
      for (let j = 0; j < 4; j++) {
        const u = side * (j + 0.5) * 1.96
        metal(u, 13.427, z + 0.444, 0.167, 0.167, 0.057, brass, pi / 4)
        metal(u, 13.427, z + 0.484, 0.083, 0.083, 0.038, j % 2 ? jade : ebony, pi / 4)
      }
    }
    // Each corner only gets one diagonal beam.
    place(0, 0, ((q + 0.5) * pi) / 2)
    timber(0, 13.566, -8.973, 0.315, 0.415, 6.013, mahogany)
    metal(0, 13.342, -8.993, 0.353, 0.064, 5.93, brass)
  }
  reset()
}

export function furnish(id, kit, side = 0, wall = 0) {
  const k = tools(kit)
  if (id === 'cabinets') return cabinets(k, side, wall)
  if (id === 'lantern') return lantern(k)
  if (id === 'folio') return books(k, ...side)
  if (side) return singleBay(id, k, side, wall)
  if (id === 'home') salon(k)
  if (id === 'dorm') sleepingQuarters(k)
  if (id === 'kitchen') refectory(k)
  if (id === 'library') readingRoom(k)
  if (id === 'council') council(k)
}

// Four sets of working archive cases flank the four doors. Their shelves
// actually carry what the adjacent room needs. The doors are below the
// service shelves, where a standing guest can reach both pull handles.
function cabinets(k, side, wall) {
  const { timber, metal, decal, tex, cyl, rod } = k
  const press = typeof tex.bindings === 'function' ? tex.bindings(collections) : tex.bindings
  const nGames = collections[wall].games.length
  const spine = [0x284841, 0x692334, 0x723b2c, 0x343949, 0x664325, 0x22333a]
  const lining = [0x354557, 0x284340, 0x601d29, 0x503c24][wall]
  const mount = [0xb9cee1, 0xb3dbce, 0xf4aa75, 0xffdb8c][wall]
  for (const i of side < 0 ? [0, 1] : [2, 3]) {
    const x = bayCentres[i]
    const cut = i + 4 * wall
    timber(x, 1.676, -11.69, 2.49, 2.58, 0.1, ebony)
    timber(x, 1.898, -11.604, 2.29, 1.95, 0.038, lining)
    // Layered woodwork. Front nosings lap the ends of both cheek boards.
    timber(x, 0.683, -11.496, 2.37, 0.487, 0.453, mahogany)
    timber(x, 0.465, -11.471, 2.43, 0.108, 0.527, ebony)
    for (const s of both) {
      const u = x + s * 1.124
      timber(u, 1.681, -11.493, 0.132, 2.459, 0.493, walnut)
      metal(u, 1.921, -11.23, 0.022, 1.879, 0.035, bronze)
      timber(x + s * 0.528, 0.706, -11.25, 0.995, 0.345, 0.053, walnut)
      timber(x + s * 0.528, 0.706, -11.216, 0.868, 0.227, 0.025, mahogany)
      metal(x + s * 0.145, 0.71, -11.19, 0.088, 0.119, 0.032, brass)
      cyl(x + s * 0.145, 0.71, -11.152, 0.025, 0.084, gold, 1, 8, 1.36, pi / 2)
      // Cast knee between the top of the reveal and the gallery joist.
      timber(u, 5.127, -10.995, 0.19, 0.209, 1.274, mahogany)
      timber(u, 4.72, -11.511, 0.184, 0.842, 0.53, walnut)
      rod([u, 4.455, -11.343], [u, 5.085, -10.535], 0.073, bronze)
      metal(u, 5.246, -10.934, 0.231, 0.191, 1.341, bronze)
    }
    for (const y of [0.93, 1.546, 2.157, 2.766]) {
      timber(x, y, -11.488, 2.38, 0.082, 0.532, walnut)
      metal(x, y + 0.003, -11.214, 2.354, 0.019, 0.023, brass)
    }
    timber(x, 2.887, -11.5, 2.46, 0.132, 0.581, mahogany)
    // The semicircle is glazed inside the stone reveal. The spokes die
    // inside the rebated rim and the hub, never in open air.
    decal(tex.fanlight, x, 3.561, -11.413, 2.429, 1.215, 0, mount)
    for (let j = 0; j <= 8; j++) {
      const a = (j * pi) / 8
      metal(
        x + 0.683 * Math.cos(a),
        2.95 + 0.683 * Math.sin(a),
        -11.352,
        1.098,
        0.034,
        0.071,
        bronze,
        a,
      )
    }
    cyl(x, 2.963, -11.356, 0.188, 0.103, brass, 1, 20, 0.82, pi / 2)
    cyl(x, 2.963, -11.287, 0.128, 0.061, lining, 2, 18, 1, pi / 2)
    metal(x, 2.963, -11.229, 0.109, 0.109, 0.061, gold, pi / 4)
    // The top row holds upright season volumes. The base and centre shelves
    // alternate folios and stacked games to give the bindings real parallax.
    for (let j = 0; j < 3; j++) {
      const y = [0.971, 1.587, 2.198][j]
      const left = (cut + j) & 1 ? -1 : 1
      const span = j === 2 ? 2 : 1
      let offset = -1.034
      const n = 6 + ((cut + j) % 3)
      for (let b = 0; b < n * span; b++) {
        const w = (0.926 + 0.13 * Math.sin(13 * b + 17 * cut + 23 * j)) / n
        const h = 0.405 + 0.061 * Math.cos(12 * cut + b * 4.564 + j * 2.162)
        const z = -11.444 + 0.031 * Math.sin(cut + 27 * j + 13 * b)
        const u = x + (offset + w / 2) * left
        const number = left === 1 ? b : n * span - b - 1
        const tone = spine[(cut * 11 + Math.floor(b / 3) + 3 * j) % spine.length]
        timber(u, y + h * 0.5, z, w - 0.004, h, 0.283, tone)
        // A small recess under each board leaves the paper block visible.
        timber(u, y + h + 0.001, z - 0.014, w - 0.029, 0.006, 0.219, 0xbaa584)
        const uv = [
          ((number % 8) * 128 + 2) / 1024,
          (Math.floor(number / 8) * 320 + 2) / 1024,
          124 / 1024,
          316 / 1024,
        ]
        decal(press, u, y + h * 0.5, z + 0.144, w - 0.005, h, 0, 0xfff3dc, 0.94, false, uv)
        offset += w
      }
      if (j === 2) continue
      const first = Math.floor(nGames / 2)
      const count = j === 0 ? first : nGames - first
      for (let b = 0; b < count; b++) {
        const z = -11.448 + 0.015 * Math.cos(b * 7 + cut)
        const h = y + b * 0.143
        const u = x + left * (0.453 + 0.047 * Math.sin(cut * 7 + b))
        const w = 0.769 + 0.124 * Math.sin(b * 6.935 + cut)
        timber(u, h + 0.064, z, w, 0.128, 0.322, b % 2 ? lining : ebony)
        timber(u, h + 0.133, z, w + 0.024, 0.02, 0.333, b % 2 ? walnut : mahogany)
        metal(u, h + 0.071, z + 0.169, 0.499, 0.086, 0.024, brass)
        timber(u, h + 0.071, z + 0.183, 0.472, 0.064, 0.01, ebony)
        const game = (j === 0 ? 0 : first) + b
        decal(press, u, h + 0.071, z + 0.19, 0.462, 0.046, 0, 0xfff3cd, 1, false, [
          (game % 2) * 0.5,
          (640 + 96 * wall + 32 * Math.floor(game / 2)) / 1024,
          0.5,
          32 / 1024,
        ])
      }
    }
  }
}
