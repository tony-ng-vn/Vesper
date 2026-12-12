import { basinWater } from './basin.js'

// Vesper is built in metres. The nave, galleries and gable share the same
// span. The garden looks through the actual south door into the playable room.
const pi = Math.PI,
  { sin, cos } = Math
const iron = 0x284246,
  blue = 0x173338,
  frame = 0x635342,
  gold = 0xd8a660,
  limestone = 0xc1ad93,
  shadowStone = 0x957967,
  oak = 0x613021,
  silver = 0xbebeba
const archRadius = 7.6,
  eave = 7.8
export function palace({
  T,
  room,
  tex,
  box,
  cyl,
  ball,
  place,
  reset,
  decal,
  shadow,
  glow,
  ring,
  sign,
  add,
  glass,
}) {
  let seed = 5819
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const sides = [-1, 1]
  const rod = (x, y, z, w, h, d, color = iron, rotation = 0) =>
    box(x, y, z, w, h, d, color, 1, rotation)
  function arc(x, y, z, r, thickness, depth, color = iron, count = 32, from = 0, to = pi) {
    const a = (to - from) / count
    for (let i = 0; i < count; i++) {
      const t = from + (i + 0.5) * a
      rod(
        x + r * cos(t),
        y + r * sin(t),
        z,
        thickness,
        2 * (r + thickness * 0.48) * Math.tan(0.5 * a),
        depth,
        color,
        t,
      )
    }
  }
  function column(x, z, h, r) {
    const bottom = 0.66
    box(x, bottom * 0.5, z, r * 3, bottom, r * 3, shadowStone)
    cyl(x, (h + bottom) * 0.5, z, r, h - bottom, iron, 1, 12, 0.82)
    for (const [f, w, d, c] of [
      [0.61, 1.66, 0.09, limestone],
      [0.72, 1.54, 0.09, frame],
      [0.84, 1.3, 0.12, gold],
      [0.96, 1.12, 0.035, gold],
      [h - 0.5, 1.04, 0.05, gold],
      [h - 0.4, 1.24, 0.1, gold],
      [h - 0.25, 1.44, 0.21, iron],
      [h - 0.1, 1.69, 0.08, gold],
    ]) {
      cyl(x, f, z, w * r, d, c, 1, 12)
    }
    rod(x, h, z, 3.4 * r, 0.12, 3.4 * r)
    for (const d of sides) rod(x + d * 0.45, h - 0.48, z, 0.076, 1.14, 0.095, iron, -d * 0.89)
  }
  // A cycle of concave arcades, guard rails, diamond balusters and handrails.
  function gallery(z, outer = false) {
    const y = 4.28
    for (const side of sides) {
      const mid = side * 7.38
      box(mid, 1.95, z - 0.57, 9.35, 3.9, 0.29, outer ? limestone : oak, outer ? 0 : 2)
      for (const h of [0.22, 0.4, 3.92, y])
        box(
          mid,
          h,
          z - 0.28,
          9.45,
          h === y ? 0.3 : 0.094,
          h === y ? 1.4 : 0.63,
          h === y ? iron : shadowStone,
          0,
        )
      for (const h of [y - 0.155, y + 0.14, y + 1.13]) rod(mid, h, z + 0.41, 9.46, 0.045, 0.064, gold)
      for (let j = 0; j < 4; j++) {
        const x = side * (3.9 + j * 2.31)
        box(x, 1.69, z - 0.395, 1.92, 2.96, 0.078, blue, 1)
        decal(outer ? tex.ice : tex.window, x, 1.93, z - 0.337, 1.73, 2.72, 0, 0xe6cfaa, 0.82)
        for (let a = -2; a <= 2; a++) rod(x + 0.37 * a, 1.77, z - 0.307, 0.029, 2.42, 0.062)
        for (const h of [1.48, 2.36]) rod(x, h, z - 0.285, 1.84, 0.031, 0.061)
        arc(x, 2.61, z - 0.26, 0.93, 0.1, 0.15, frame, 12)
        for (const d of sides) rod(x + d * 0.935, 1.52, z - 0.256, 0.094, 2.28, 0.14)
        column(x - side * 1.153, z + 0.15, 4.02, 0.153)
        for (let k = 0; k < 4; k++) {
          const p = x + (0.58 * k - 0.87)
          rod(p, y + 0.616, z + 0.39, 0.036, 0.99, 0.046)
          rod(p, y + 0.635, z + 0.42, 0.321, 0.321, 0.042, k % 2 === 0 ? frame : gold, pi / 4)
          rod(p, y + 0.635, z + 0.456, 0.23, 0.23, 0.037, blue, pi / 4)
        }
      }
    }
    for (const d of sides) column(d * 2.56, z + 0.16, 4.91, 0.25)
    arc(0, 2.43, z + 0.14, 2.57, 0.23, 0.28, gold)
    arc(0, 2.43, z + 0.12, 2.76, 0.12, 0.39, iron)
    rod(0, 5.18, z, 5.42, 0.4, 0.34, iron)
  }
  function gable(z) {
    const r = archRadius
    for (let j = -8; j <= 8; j++) {
      const x = j * 0.88
      const top = eave + Math.sqrt(r * r - x * x)
      const start = Math.abs(j) <= 3 ? 5.3 : 4.49
      rod(x, (start + top) * 0.5, z, 0.055, top - start, 0.12, iron)
    }
    for (const h of [5.44, 6.62, eave, 9.14, 10.5, 11.86, 13.22, 14.58]) {
      const half = h <= eave ? 12 : Math.sqrt(r * r - (h - eave) ** 2)
      rod(0, h, z, 2 * half, 0.058, 0.14, h === eave ? gold : iron)
    }
    for (const side of sides) {
      for (let j = 0; j < 6; j++) rod(side * (7.64 + j * 0.79), 6.14, z, 0.056, 3.37, 0.12, iron)
      for (let j = 0; j < 4; j++) arc(side * (7.99 + j * 1.08), 6.98, z, 0.512, 0.035, 0.122, gold, 8)
    }
    for (const [radius, w, c] of [
      [r, 0.26, iron],
      [r - 0.29, 0.09, gold],
      [r - 0.69, 0.1, iron],
      [r - 1.39, 0.043, iron],
      [r - 3.22, 0.069, frame],
      [r - 5.01, 0.064, gold],
    ])
      arc(0, eave, z + 0.125, radius, w, 0.2, c, 40)
    for (let i = 0; i < 25; i++) {
      const a = (pi * i) / 24
      rod(
        cos(a) * r * 0.475,
        eave + sin(a) * r * 0.475,
        z + 0.225,
        r * 0.945,
        0.043,
        0.066,
        i % 3 ? iron : frame,
        a,
      )
      if (i % 2 === 0) ball((r - 0.49) * cos(a), eave + (r - 0.49) * sin(a), z + 0.22, 0.105, gold)
    }
    cyl(0, eave, z + 0.33, 1.61, 0.31, frame, 1, 48, 1, pi / 2)
    cyl(0, eave, z + 0.529, 1.49, 0.13, blue, 1, 48, 1, pi / 2)
    ring(0, eave, z + 0.621, 1.395, 0.042, gold)
    decal(tex.clock, 0, eave, z + 0.62, 2.7, 2.7)
    glass.panel([
      [-12, 4.4, z],
      [12, 4.4, z],
      [12, eave, z],
      [-12, eave, z],
    ])
    for (let i = 0; i < 32; i++) {
      let a = (i * pi) / 32,
        b = ((i + 1) * pi) / 32
      glass.panel([
        [0, eave, z],
        [r * cos(a), eave + r * sin(a), z],
        [r * cos(b), eave + r * sin(b), z],
      ])
    }
  }
  function nave() {
    // Repeated three metre truss bays share the spring line of both gables.
    const r = archRadius
    for (let j = -4; j <= 4; j++) {
      const z = j * 2.963
      arc(0, eave, z, r, 0.16, 0.21, iron)
      arc(0, eave, z, r - 0.38, 0.064, 0.125, gold)
      for (const d of sides) {
        column(d * r, z, eave, 0.139)
        rod(d * (r + 2.2), eave, z, 4.59, 0.16, 0.19)
      }
      for (let k = 0; k < 32; k++) {
        const a = (pi * (k + 0.5)) / 32
        rod(
          (r - 0.209) * cos(a),
          eave + (r - 0.209) * sin(a),
          z,
          0.061,
          0.727,
          0.087,
          frame,
          a + (k % 2 === 0 ? 0.44 : -0.44),
        )
      }
    }
    for (let k = 0; k <= 40; k++) {
      const a = (pi * k) / 40
      const x = r * cos(a),
        h = eave + r * sin(a)
      rod(x, h, 0, 0.047, 0.089, 23.84, iron, a)
      if (k < 40) {
        const t = (pi * (k + 1)) / 40
        glass.panel([
          [x, h, -11.86],
          [x, h, 11.86],
          [r * cos(t), eave + r * sin(t), 11.86],
          [r * cos(t), eave + r * sin(t), -11.86],
        ])
      }
    }
    for (let d of sides) {
      glass.panel([
        [d * r, eave, -11.9],
        [d * 12, eave, -11.9],
        [d * 12, eave, 11.9],
        [d * r, eave, 11.9],
      ])
      for (let i = 0; i < 7; i++) rod(d * (r + 0.62 * i), eave, 0, 0.048, 0.081, 23.87)
      for (let h of [4.23, 4.41, 5.34, 7.74]) rod(d * r, h, 0, 0.18, 0.095, 23.88, h > 5 ? gold : iron)
      // The gallery projects above the aisle, clear of the playable floor.
      box(d * 9.72, 4.28, 0, 4.32, 0.19, 23.7, oak, 2)
      for (let j = -24; j <= 24; j++) {
        rod(d * r, 4.9, j * 0.485, 0.045, 0.866, 0.045)
        if (j % 3 === 0) ball(d * r, 5.41, j * 0.485, 0.077, gold)
      }
      for (const j of [-3, -1, 1, 3]) {
        place(d * r, j * 2.963, (-d * pi) / 2)
        decal(tex.banner, 0, 4.685, 0.19, 0.94, 3.64)
        rod(0, 6.55, 0, 1.166, 0.048, 0.06, gold)
        reset()
      }
    }
    gallery(11.58, true)
    gable(11.84)
    place(0, 11.79, pi)
    cyl(0, eave, 0.15, 1.59, 0.19, frame, 1, 48, 1, pi / 2)
    decal(tex.clock, 0, eave, 0.253, 2.94, 2.94)
    ring(0, eave, 0.271, 1.477, 0.057, gold)
    decal(sign('SOUTH GARDENS'), 0, 5.16, 0.568, 3.072, 0.43)
    for (const d of sides)
      for (let j = 0; j < 4; j++) {
        const x = d * (3.9 + j * 2.31)
        box(x, 1.91, 1.01, 1.94, 3.53, 0.098, oak, 2)
        decal(tex.ice, x, 2.06, 1.08, 1.69, 3.1)
        for (let a = -2; a <= 2; a++) rod(x + a * 0.365, 1.92, 1.108, 0.036, 2.71, 0.074)
        for (let h of [0.64, 1.68, 2.69]) rod(x, h, 1.102, 1.87, 0.05, 0.09)
        arc(x, 2.67, 1.12, 0.938, 0.106, 0.157, frame, 16)
        column(x - d * 1.151, 1.16, 4.33, 0.146)
      }
    reset()
    for (const d of sides) {
      place(0, 0, (d * pi) / 2)
      gallery(-11.28)
      box(0, 6.044, -11.84, 24, 3.86, 0.22, limestone)
      for (const x of [-10.37, -8.24, -6.11, -3.98, -1.85, 1.85, 3.98, 6.11, 8.24, 10.37]) {
        decal(tex.window, x, 6.08, -11.64, 1.91, 3.11)
        for (const h of [4.58, 6.14, 7.53]) rod(x, h, -11.6, 2.1, 0.05, 0.05)
        rod(x, 6.12, -11.6, 0.06, 3.02, 0.11)
        arc(x, 6.88, -11.55, 0.91, 0.059, 0.11, frame, 10)
      }
      decal(sign(d > 0 ? 'Clock Court' : 'The Mint'), 0, 5.15, -10.88, 3.74, 0.59)
    }
    reset()
    // Silk canopy with a sewn scalloped edge. The pleats open from one
    // gathered point so neighbouring folds cast and receive different light.
    const pleats = [],
      folds = []
    for (let i = 0; i <= 384; i++) {
      const q = i / 192 - 1,
        u = pi * 48 * q
      const bottom = 9.48 + 1.65 * Math.pow(Math.abs(q), 2) + 0.045 * cos(u)
      for (let k = 0; k <= 12; k++) {
        const v = k / 12
        const x = 10.42 * q * (0.034 + 0.966 * v)
        const y = 14.95 * (1 - v) + bottom * v - 0.85 * sin(v * pi)
        const z = -8.71 - 2.89 * v + 0.68 * sin(v * pi) + (0.03 + 0.137 * v) * cos(u)
        const a = pleats.length / 3
        pleats.push(x, y, z)
        if (i && k) folds.push(a - 14, a - 13, a - 1, a - 1, a - 13, a)
      }
    }
    const silk = new T.BufferGeometry()
    silk.setAttribute('position', new T.Float32BufferAttribute(pleats, 3))
    silk.setIndex(folds)
    silk.computeVertexNormals()
    add(silk, 0, 0, 0, 1, 1, 1, 0xc09461, 4)
    // Organ case bridges the doorway to the Card Salon.
    box(0, 8.28, -11.73, 24, 7.2, 0.37, 0x8a654b, 2)
    for (const d of sides) {
      box(d * 7.25, 2.5, -11.07, 9.37, 5.06, 1.66, oak, 2)
      for (let k = 0; k < 6; k++) {
        const x = d * (3.3 + k * 1.46)
        box(x, 2.94, -10.19, 1.25, 3.36, 0.114, 0x733e27, 2)
        rod(x, 2.97, -10.097, 0.73, 0.73, 0.077, gold, pi / 4)
        rod(x, 2.97, -10.051, 0.645, 0.645, 0.096, blue, pi / 4)
        for (let a of sides) rod(x + a * 0.674, 2.91, -10.082, 0.055, 3.55, 0.12, gold)
        rod(x, 1.134, -10.015, 1.57, 0.085, 0.133, gold)
      }
      column(d * 2.64, -10.08, 4.81, 0.292)
    }
    arc(0, 2.44, -10.11, 2.65, 0.19, 0.28, gold)
    for (let k = -3; k <= 3; k++) {
      const x = k * 2.47,
        w = k === 0 ? 2.53 : 2.37
      const height = [11.48, 9.56, 10.68, 8.94][Math.abs(k)]
      const foot = 4.92 - Math.abs(k) * 0.08
      box(x, (height + foot) * 0.5, -10.22, w, height - foot, 0.94, 0x381f1c, 2)
      for (let j = -6; j <= 6; j++) {
        const X = x + (j * w) / 14.9
        const length = height - foot - 0.54 - (k % 2 === 0 ? Math.abs(j) : 6 - Math.abs(j)) * 0.156
        const z = -9.48 + 0.16 * cos(j * 0.37)
        cyl(X, foot + length / 2 + 0.01, z, 0.078, length, silver, 1, 12)
        cyl(X, foot + 0.234, z, 0.081, 0.48, 0x6d6966, 1, 12, 1)
        cyl(X, foot + 0.418, z, 0.084, 0.057, blue, 1, 12)
        for (const y of [foot + 0.47, foot + length]) cyl(X, y, z, 0.084, 0.044, gold, 1, 12)
      }
      for (const a of sides) {
        const X = x + a * w * 0.5
        box(X, (height + foot) * 0.5, -9.58, 0.19, height - foot, 0.67, oak, 2)
        rod(X, (height + foot) * 0.5, -9.233, 0.058, height - foot, 0.06, gold)
        ball(X, height + 0.16, -9.59, 0.148, gold)
      }
      for (const y of [foot - 0.18, foot - 0.021, height - 0.14, height]) {
        box(x, y, -9.684, w + 0.18, 0.119, 1.22, y === height ? oak : gold, y === height ? 2 : 1)
      }
      arc(x, height - 0.73, -9.221, w * 0.425, 0.082, 0.14, gold, 16)
    }
    decal(sign('CARD SALON'), 0, 4.72, -8.99, 2.92, 0.51)
    for (const d of sides) {
      decal(tex.banner, d * 9.84, 6.87, -9.764, 1.67, 6.04)
      glow(d * 8.68, 7.63, -9.19, 6.2, 0xffdc9e, 0.29)
      palm(9.62 * d, -8.7, 1.12)
    }
    const beamGeometry = new T.BoxGeometry()
    // Coloured panels, carved crest and cornice on the organ's solid case.
    for (const d of sides) {
      for (let h of [0.38, 0.69, 4.07, 4.24])
        box(d * 7.09, h, -9.98, 8.61, 0.11, 0.14, h === 0.69 ? gold : oak, h === 0.69 ? 1 : 2)
      for (let i = 0; i < 5; i++) {
        const x = d * (3.46 + i * 1.46)
        arc(x, 3.393, -9.987, 0.632, 0.068, 0.083, frame, 12)
        for (const h of [1.28, 1.39, 3.65, 3.725]) rod(x, h, -9.965, 1.194, 0.036, 0.064, gold)
        for (let j = 0; j < 5; j++) rod(x + (j - 2) * 0.218, 1.821, -10.001, 0.063, 0.701, 0.091, frame)
        for (const y of [2.737, 3.113]) ball(x, y, -9.945, 0.043, gold)
      }
    }
    for (let j = -4; j <= 4; j++) {
      const x = j * 2.47
      const height = [11.48, 9.56, 10.68, 8.94, 7.5][Math.abs(j)]
      if (Math.abs(j) < 4) {
        for (let k of sides) {
          const u = x + k * 0.91
          rod(u, height + 0.15, -9.355, 0.143, 0.604, 0.157, frame)
          cyl(u, height + 0.48, -9.34, 0.116, 0.4, gold, 1, 8, 0.048)
        }
        arc(x, height - 0.18, -9.233, 0.865, 0.076, 0.104, oak, 18)
        arc(x, height - 0.18, -9.217, 0.719, 0.042, 0.084, gold, 18)
        for (let t = 0; t < 9; t++) {
          const a = ((t + 0.5) * pi) / 9
          rod(x + 0.451 * cos(a), height - 0.148 + 0.451 * sin(a), -9.202, 0.388, 0.036, 0.052, gold, a)
        }
        ball(x, height - 0.118, -9.184, 0.145, gold)
      }
    }
    for (const side of sides) {
      for (let j = -3; j <= 3; j++) {
        const center = 2.963 * (j + 0.5)
        const X = side * 7.536
        for (const d of sides) {
          box(X, 3.61, center + d * 1.008, 0.14, 0.144, 1.329, iron, 1, 0)
          const brace = beamGeometry
          add(brace, X, 3.696, center + d * 1.009, 0.12, 1.329, 0.123, iron, 1, d * 0.78)
          for (let n = 0; n < 4; n++) {
            const y = 4.85 + 0.311 * sin((n * pi) / 2),
              z = center + 0.311 * cos((n * pi) / 2) + d * 0.621
            add(beamGeometry, X, y, z, 0.057, 0.44, 0.044, frame, 1, -pi * 0.25 + (n * pi) / 2)
          }
        }
      }
    }
    for (const d of sides) {
      box(d * 1.97, 0.013, 0, 0.052, 0.014, 23.6, gold, 1)
      box(d * 2.043, 0.014, 0, 0.021, 0.017, 23.6, gold, 1)
    }
  }
  // Narrow leaflets bend down along each radial frond. They share one mesh.
  function palm(x, z, scale) {
    cyl(x, 0.454 * scale, z, 0.4 * scale, 0.87 * scale, limestone, 0, 14, 1.35)
    for (const y of [0.14, 0.74, 0.9])
      cyl(x, y * scale, z, (0.427 + y * 0.17) * scale, 0.067 * scale, frame, 1, 14)
    cyl(x, 1.29 * scale, z, 0.106 * scale, 1.39 * scale, oak, 2, 9, 0.7)
    const points = [],
      indices = []
    for (let j = 0; j < 19; j++) {
      const a = j * 2.4,
        run = 1.074 + random() * 0.762,
        h = 0.6 + random() * 1.62
      const at = (t, w, bend) => [
        cos(a) * t * run + sin(a) * w,
        1.94 + sin(t * 1.92) * h - 1.21 * t * t - bend,
        sin(a) * t * run - cos(a) * w,
      ]
      for (let k = 0; k < 20; k++) {
        const t = k * 0.05
        for (const d of sides) {
          const w = d * (0.03 + 0.303 * sin(t * pi))
          let n = points.length / 3
          points.push(
            ...at(t, 0, 0),
            ...at(t + 0.054, 0, 0),
            ...at(t + 0.154, w, 0.256),
            ...at(t + 0.12, w * 0.94, 0.205),
          )
          indices.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 2, n + 1, n, n + 3, n + 2, n)
        }
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const normals = geo.attributes.normal.array
    for (let i = 0; i < normals.length; i += 3) {
      let a = i * 0.347
      normals.set([0.44 * cos(a), 0.806, 0.4 * sin(a)], i)
    }
    add(geo, x, 0, z, scale, scale, scale, 0x537137, 4)
  }
  function tower(x, z) {
    const h = 15.8
    box(x, 1.94, z, 2.83, 3.88, 2.83, limestone)
    for (const dir of sides) {
      for (const b of sides) rod(x + dir * 1.077, 9.36, z + b * 1.077, 0.153, 11.98, 0.153)
      for (let j = 0; j < 5; j++) {
        const y = 4.58 + j * 2.31
        rod(x, y, z + dir * 1.05, 0.092, 3.04, 0.092, frame, dir * 0.755)
        rod(x, y, z + dir * 1.05, 0.092, 3.04, 0.092, frame, -dir * 0.755)
      }
    }
    for (let i = 0; i < 6; i++) {
      const y = 3.45 + i * 2.31
      rod(x, y, z, 2.53, 0.167, 2.53)
      rod(x, y + 0.132, z, 2.59, 0.075, 2.59, gold)
      for (let side of sides) {
        rod(x, y + 0.67, z + side * 1.14, 2.37, 0.049, 0.069, iron)
        for (let k = -5; k <= 5; k++)
          rod(x + k * 0.218, y + 0.379, z + side * 1.14, 0.048, 0.53, 0.048, frame)
      }
    }
    cyl(x, h, z, 1.95, 1.93, iron, 1, 10)
    for (let j = 0; j < 20; j++) {
      let a = (2 * pi * j) / 20
      cyl(x + cos(a) * 1.96, h, z + sin(a) * 1.96, 0.052, 1.98, gold)
    }
    for (let y of [h - 0.963, h + 0.91, h + 1.08]) cyl(x, y, z, 2.12, 0.081, gold, 1, 20)
    cyl(x, h + 1.62, z, 2.15, 1.49, 0x2e4643, 1, 10, 0.133)
    cyl(x, h + 2.45, z, 0.18, 0.34, gold)
    ball(x, h + 2.75, z, 0.186, gold)
  }
  function gardens() {
    for (let d of sides) {
      tower(d * 18.8, -14.6)
      for (let j = 0; j < 6; j++) {
        let x = d * (13.99 + j * 4.2)
        box(x, 3.91, -12.6, 4.26, 7.85, 1.16, iron)
        for (let h of [2.6, 6.18]) {
          for (let k = -3; k <= 3; k++) {
            const xx = x + k * 0.58
            rod(xx, h, -11.97, 0.555, 3.17, 0.088, (j + k) % 3 === 0 ? 0x34474a : 0x4a5c5d)
            for (const y of [-1.125, -0.553, 0.563, 1.131])
              rod(xx, h + y, -11.826, 0.576, 0.027, 0.038, frame)
            rod(xx + 0.28, h, -11.89, 0.062, 3.4, 0.088, iron)
          }
          rod(x, h, -11.91, 4.2, 0.081, 0.088, iron)
          rod(x, h - 1.71, -11.82, 4.22, 0.14, 0.34, gold)
        }
        box(x, 0.56, -11.8, 4.2, 1.12, 0.46, limestone)
        column(x + d * 2.09, -11.62, 8.49, 0.23)
        // The glazed west and east roofs carry the same radial rhythm
        // as the main vault, with a smaller clear span.
        for (const h of [2.61, 6.09])
          glass.panel([
            [x - 2.02, h - 1.59, -11.894],
            [x + 2.02, h - 1.59, -11.894],
            [x + 2.02, h + 1.59, -11.894],
            [x - 2.02, h + 1.59, -11.894],
          ])
        arc(x, 7.68, -11.77, 2.12, 0.12, 0.2, iron, 20)
        arc(x, 7.68, -11.75, 1.875, 0.057, 0.144, frame, 20)
        for (let i = 0; i < 16; i++) {
          let a = (pi * i) / 16,
            b = (pi * (i + 1)) / 16
          let xx = x + 2.1 * cos(a),
            yy = 7.68 + 2.1 * sin(a)
          const xn = x + 2.1 * cos(b),
            yn = 7.68 + 2.1 * sin(b)
          rod(x + cos(a), 7.68 + sin(a), -11.78, 2.06, 0.048, 0.065, iron, a)
          rod(xx, yy, -16.12, 0.066, 0.064, 8.491)
          glass.panel([
            [x, 7.68, -11.8],
            [xx, yy, -11.8],
            [xn, yn, -11.8],
          ])
          glass.panel([
            [xx, yy, -11.91],
            [xn, yn, -11.91],
            [xn, yn, -20.36],
            [xx, yy, -20.36],
          ])
        }
        for (const h of [7.79, 7.91, 4.34, 4.19])
          rod(x, h, -11.68, 4.24, 0.075, 0.22, h === 7.91 || h === 4.19 ? gold : frame)
        for (const e of sides) decal(tex.window, x + e, 6.1, -11.901, 1.91, 3.08, 0, 0xa19b88, 0.46)
      }
      const x = 5.85 * d,
        z = -0.6
      for (const [y, w, depth, color] of [
        [0.06, 2.25, 0.108, shadowStone],
        [0.16, 2.11, 0.16, limestone],
        [0.34, 2.035, 0.26, shadowStone],
        [0.485, 2.132, 0.091, limestone],
        [0.542, 1.966, 0.043, 0x497575],
      ]) {
        cyl(x, y, z, w, depth, color, color === 0x497575 ? 1 : 0, 40)
      }
      for (const [height, r, depth, top] of [
        [0.66, 0.72, 0.22, 0.72],
        [1, 0.44, 0.56, 0.66],
        [1.37, 0.23, 0.22, 4.2],
        [1.62, 0.15, 0.52, 1.46],
        [1.99, 0.21, 0.189, 2.3],
        [2.15, 0.131, 0.287, 0.82],
      ]) {
        cyl(x, height, z, r, depth, limestone, 0, 20, top)
      }
      for (const [y, r] of [
        [0.73, 0.537],
        [1.49, 0.985],
        [2.084, 0.503],
        [2.22, 0.176],
      ])
        cyl(x, y, z, r, 0.06, frame, 1, 28)
      for (const pos of [-6, 5.15]) {
        box(x, 0.125, pos, 5.24, 0.25, 2.87, limestone)
        box(x, 0.276, pos, 4.87, 0.22, 2.53, 0x456038, 4)
        for (let k = 0; k < 34; k++) {
          const dx = (random() - 0.5) * 4.65,
            dz = (random() - 0.5) * 2.08
          const w = 0.74 + random() * 0.28
          const blooms = random() > 0.37
          for (let j = 0; j < 3; j++)
            glass.spray?.(
              x + dx,
              0.23,
              pos + dz,
              w,
              0.64 + w * 0.08,
              (j * pi) / 3 + k,
              blooms && j !== 1 ? 3 : 2,
              0.75 + 0.32 * random(),
              0.29,
            )
          if (k % 2 === 0) ball(x + dx, 0.375, pos + dz, 0.291, 0x23341b, 4, 0.45)
        }
        for (const e of sides) {
          const xx = x + e * 1.781
          cyl(xx, 1.15, pos, 0.067, 1.686, oak, 2)
          cyl(xx, 1.8, pos, 0.366, 2.08, 0x213616, 4, 8, 0.053)
          for (let k = 0; k < 56; k++) {
            const a = k * 2.39996,
              h = k / 56,
              r = 0.424 * (1 - h * 0.88)
            glass.spray?.(
              xx + cos(a) * r,
              0.48 + h * 2.054,
              pos + sin(a) * r,
              0.268 + r * 1.21,
              0.53 + r * 0.73,
              -a + pi / 2,
              1,
              0.74 + random() * 0.47,
              0.21,
            )
          }
        }
      }
      for (const offset of [2.6, 2.78]) box(d * offset, 0.017, 0, 0.068, 0.029, 23.74, frame, 1)
      for (const angle of [0, pi / 2]) {
        place(0, 0, angle)
        const edge = angle ? 10.71 : 10.28
        if (angle || d > 0) {
          box(0, 0.36, edge * d, 22, 0.72, 0.394, limestone)
          for (let j = -12; j <= 12; j++) column(j * 0.87, edge * d, 0.92, 0.071)
          box(0, 0.958, d * edge, 22, 0.106, 0.502, limestone)
        }
        reset()
      }
    }
    // Distant garden beyond the balustrades. Keep a continuous horizon.
    box(0, -0.69, 7, 103, 1, 96, 0x627344, 4)
    for (let i = 0; i < 86; i++) {
      const a = -0.29 + random() * (pi + 0.58),
        dist = 17 + random() * 28
      const x = cos(a) * dist,
        z = sin(a) * dist
      const h = 2.29 + random() * 6
      cyl(x, h * 0.32, z, 0.1 + h * 0.026, h * 0.694, oak, 2, 7, 0.39)
      const r = Math.min(h * 0.528, 3.63)
      for (let k = 0; k < 7; k++) {
        const b = k * 2.39996 + i
        const reach = k ? r * (0.44 + random() * 0.384) : 0
        const X = x + cos(b) * reach,
          Z = z + sin(b) * reach,
          Y = h * (k ? 0.389 + random() * 0.37 : 0.75)
        const sx = sin(b) * reach
        const sy = Y - h * 0.36
        cyl(
          (x + X) * 0.5,
          (Y + h * 0.36) * 0.5,
          (z + Z) * 0.5,
          0.115,
          Math.hypot(sy, reach),
          oak,
          2,
          5,
          0.268,
          Math.atan2(sx, sy),
          Math.atan2(x - X, Math.hypot(sx, sy)),
        )
        for (let q = 0; q < 3; q++) {
          const az = b + (q * pi) / 3
          const w = (1.22 + 0.48 * random()) * r
          glass.spray?.(
            X,
            Y - r * 0.23,
            Z,
            w,
            w,
            az,
            0,
            0.54 + 0.4 * random() + k * 0.013,
            random() - 0.47,
          )
        }
      }
    }
  }
  function chamber(type) {
    const morning = type === 'mint'
    for (const d of sides) {
      for (let j = -2; j <= 2; j++) {
        const z = 4.72 * j
        if (j) column(d * 9.63, z, 7.51, 0.183)
        if (j === -2 || j === 2) palm(d * 8.96, z * 0.97, 1.05)
      }
    }
    // A fan-vaulted hall of escapements and a sunken, octagonal mint.
    if (!morning) {
      for (let z of [-9.6, -4.8, 0, 4.8, 9.6]) {
        for (const d of sides) {
          for (const s of [0, 0.223]) {
            arc(
              d * 2.61,
              3.268,
              z,
              6.99 - s,
              0.182 - s * 0.33,
              0.41,
              s === 0 ? frame : gold,
              20,
              d < 0 ? pi * 0.742 : 0,
              d < 0 ? pi : pi * 0.258,
            )
          }
          rod(d * 9.42, 1.63, z, 0.33, 3.26, 0.418, blue)
          cylinderBand(d * 9.42, 3.174, z)
        }
      }
      for (let d of sides) {
        place(d * 0, 0, (d * pi) / 2)
        for (const x of [-7.17, 7.17]) {
          // Three meshed gears and long pendulums each sit inside an arched case.
          box(x, 3.42, -10.997, 3.24, 6.71, 0.35, 0x262932, 1)
          for (const side of sides) rod(x + side * 1.648, 3.43, -10.739, 0.122, 6.89, 0.221, frame)
          arc(x, 5.89, -10.689, 1.571, 0.121, 0.217, gold, 20)
          for (let k of [-1, 1]) rod(x + k * 0.114, 2.26, -10.321, 0.047, 3.55, 0.055, gold)
          cyl(x, 1.27, -10.253, 0.53, 0.226, gold, 1, 32, 1, pi / 2)
          decal(tex.clock, x, 1.27, -10.109, 0.937, 0.937)
          for (const [u, h, r, n] of [
            [0, 5.635, 1.237, 36],
            [-0.62, 3.744, 0.707, 22],
            [0.88, 4.201, 0.478, 16],
          ]) {
            ring(x + u, h, -10.315, r * 0.87, r * 0.083, gold, 0, 32)
            cyl(x + u, h, -10.299, r * 0.145, 0.212, frame, 1, 16, 1, pi / 2)
            for (let k = 0; k < n; k++) {
              const a = (k * 2 * pi) / n
              rod(
                x + u + r * 0.973 * cos(a),
                h + r * 0.973 * sin(a),
                -10.31,
                0.192,
                0.091,
                0.116,
                frame,
                a,
              )
            }
            for (let k = 0; k < 4; k++)
              rod(x + u, h, -10.329, 1.744 * r, 0.063, 0.101, gold, (k * pi) / 4)
          }
        }
        reset()
      }
      function cylinderBand(x, h, z) {
        cyl(x, h, z, 0.339, 0.205, gold, 1, 8)
      }
    } else {
      for (let i = 0; i < 8; i++) {
        place(0, 0, (i * pi) / 4)
        for (const h of [5.49, 5.745, 6.55, 6.748, 7.133])
          rod(0, h, 8.445, 7.08, 0.104, 0.173, h === 5.49 || h === 6.748 ? gold : oak)
        box(0, 6.023, 8.452, 7.02, 0.912, 0.179, 0x533428, 2)
        for (const q of [-1, 1]) {
          rod(q * 1.776, 6.04, 8.314, 3.39, 0.478, 0.098, 0x1c5143)
          for (let t = 0; t < 8; t++)
            rod(q * 1.776 + (t - 3.5) * 0.402, 6.04, 8.239, 0.177, 0.174, 0.039, gold, pi * 0.25)
        }
        const x = 3.48
        box(x, 1.048, 8.389, 0.745, 2.096, 0.784, 0x7b3427, 2)
        cyl(x, 3.873, 8.389, 0.294, 3.89, 0x603228, 2, 12, 0.784)
        for (let h of [0.294, 1.79, 2.003, 2.217, 4.988, 5.233, 5.416])
          cyl(x, h, 8.389, h < 2.12 ? 0.494 : 0.381, 0.137, gold, 1, 12)
        reset()
      }
      for (let i = 0; i < 6; i++) {
        const r = 4.89 + i * 0.58
        ring(0, 7.64 - i * 0.222, 0, r, 0.118, i % 2 ? frame : gold, pi / 2, 48)
      }
    }
    for (let i = 0; i < 16; i++) {
      place(0, 0, (i * pi) / 8)
      rod(0, 7.48, 3.94, 0.14, 0.2, 7.8)
      rod(0, 7.34, 3.94, 0.054, 0.067, 7.7, gold)
    }
    reset()
    for (const [r, h] of [
      [4.061, 7.17],
      [3.48, 6.94],
      [2.04, 6.73],
    ]) {
      ring(0, h, 0, r, 0.06, gold, pi / 2, 64)
      for (let k = 0; k < 16; k++) {
        const a = (k * pi) / 8
        cyl(cos(a) * r, (h + 7.8) * 0.5, sin(a) * r, 0.031, 7.8 - h, iron)
      }
    }
    cyl(0, 6.481, 0, 0.051, 2.289, gold, 1, 10)
    if (morning) {
      for (let k = 0; k < 39; k++) {
        const a = (k * pi * 2) / 39
        const r = 1.56
        const len = 0.96 + 0.71 * sin(a * 5)
        rod(r * cos(a), 4.83 + r * sin(a), -0.24, 0.059, len, 0.097, gold, a + pi * 0.5)
      }
      ball(0, 4.82, 0, 1.137, 0xffda84, 3)
      ring(0, 4.82, 0, 1.31, 0.038, gold)
      glow(0, 4.82, 1.2, 7.09, 0xffb354, 0.47)
    } else {
      for (let j = 0; j < 4; j++) {
        place(0, 0, (j * pi) / 2)
        box(0, 4.74, 1.47, 3.066, 2.29, 0.22, blue, 1)
        decal(tex.clock, 0, 4.75, 1.61, 2.096, 2.096)
        for (const d of sides) rod(d * 1.44, 4.74, 1.62, 0.077, 2.35, 0.29, gold)
        for (const h of [3.57, 5.96]) rod(0, h, 1.41, 3.14, 0.122, 0.51, gold)
      }
    }
    reset()
  }
  reset()
  if (room.id === 'orangery') nave()
  else if (room.id === 'promenade') gardens()
  else chamber(room.id)
  reset()
}

// Glass stays out of the opaque ambient-occlusion geometry. The surrounding
// sky and its reflection in each pane use the same environment and azimuth.
const environment = `
uniform sampler2D sky;
vec3 atmosphere(vec3 d){
  d=normalize(d);
  float a=atan(d.x,-d.z)/6.283185;
  float u=fract(.708+a);
  float v=clamp(.507+asin(clamp(d.y,-1.,1.))*.141,.006,.99);
  vec3 photo=texture2D(sky,vec2(u,v)).rgb;
  float horizon=smoothstep(-.18,.23,d.y);
  float son=max(dot(d,normalize(vec3(-.53,.83,-.84))),0.);
  vec3 tint=pow(max(photo,vec3(.002)),vec3(2.1))*vec3(1.32,1.036,.91);
  tint=mix(vec3(.977,.736,.492),tint,.25+.74*horizon);
  tint+=vec3(1.,.77,.42)*(.22*pow(son,12.)+1.72*pow(son,420.));
  // Compress the shoulder of the sky independently of the building.
  // This keeps lit cloud detail and its colour in the glazing.
  vec3 excess=max(tint-.705,vec3(0.));
  tint=min(vec3(.705),tint)+.237*excess/(.275+excess);
  return mix(vec3(.38,.316,.237),tint,smoothstep(-.14,.035,d.y));
}
`
export function envelope(T, root, texture, leaves) {
  const sky = new T.Mesh(
    new T.SphereGeometry(67, 36, 24),
    new T.ShaderMaterial({
      uniforms: { sky: { value: texture } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }`,
      fragmentShader:
        environment +
        `
    varying vec3 ray;
    void main(){
      // Rays at eye height that continue through several distant interior
      // portals fade into the dark house instead of revealing open sky.
      vec3 d=normalize(ray);
      float t=(35.-cameraPosition.z)/min(-.001,d.z);
      vec3 farWall=cameraPosition+d*t;
      bool intoHouse=d.z<0.&&abs(farWall.x)<12.&&farWall.y<7.8;
      gl_FragColor=vec4(intoHouse?vec3(.021,.014,.011):atmosphere(ray),1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  sky.renderOrder = 8
  sky.frustumCulled = false
  sky.userData.sky = true
  root.add(sky)
  const points = [],
    indices = []
  const sprays = [],
    uv = [],
    light = [],
    faces = [],
    infill = []
  return {
    spray(x, y, z, w, h, a, s, t, lean = 0) {
      const base = sprays.length / 3
      for (const v of [0, 1])
        for (const u of [0, 1]) {
          const d = (u - 0.5) * w
          sprays.push(
            x + d * cos(a) + lean * v * h * sin(a),
            y + v * h,
            z - d * sin(a) + lean * v * h * cos(a),
          )
          uv.push(((s % 2) + 0.01 + u * 0.98) / 2, (1 - Math.floor(s / 2) + 0.01 + 0.98 * v) / 2)
          light.push(t * (0.36 + v * 0.82))
        }
      const run = (s === 0 ? base % 12 : base % 8) ? infill : faces
      run.push(base, base + 1, base + 2, base + 3, base + 2, base + 1)
    },
    panel(corners) {
      const k = points.length / 3
      points.push(...corners.flat())
      indices.push(k, k + 1, k + 2)
      if (corners.length === 4) indices.push(k, k + 2, k + 3)
    },
    finish() {
      if (sprays.length) {
        const foliage = new T.BufferGeometry()
        for (const [name, values, n] of [
          ['position', sprays, 3],
          ['uv', uv, 2],
          ['luma', light, 1],
        ])
          foliage.setAttribute(name, new T.Float32BufferAttribute(values, n))
        foliage.setIndex(faces.concat(infill))
        foliage.userData.primary = faces.length
        const tree = new T.Mesh(
          foliage,
          new T.ShaderMaterial({
            side: T.DoubleSide,
            uniforms: { garden: { value: leaves } },
            vertexShader: `attribute float luma;varying vec2 st;varying float power;varying vec3 p;
            void main(){ st=uv;power=luma;p=(modelMatrix*vec4(position,1.)).xyz;
              gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
            fragmentShader: `uniform sampler2D garden;varying float power;varying vec3 p;varying vec2 st;
            void main(){
              vec4 sample0=texture2D(garden,st,-.4);
              if(sample0.a<.36)discard;
              float d=length(cameraPosition-p);
              vec3 radial=normalize(p-cameraPosition);
              float trans=pow(max(0.,dot(radial,normalize(vec3(-.53,.83,-.84)))),8.);
              vec3 c=pow(sample0.rgb,vec3(2.15))*vec3(1.,.87,.659)*power;
              c+=trans*vec3(.16,.094,.044);
              c=mix(c,vec3(.50,.398,.264),1.-exp(-d*.0088));
              gl_FragColor=vec4(c,1.);
              #include <colorspace_fragment>
            }`,
          }),
        )
        tree.renderOrder = 2
        root.add(tree)
      }
      if (!points.length) return
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      g.setIndex(indices)
      g.computeVertexNormals()
      const panes = new T.Mesh(
        g,
        new T.ShaderMaterial({
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false,
          forceSinglePass: true,
          uniforms: { sky: { value: texture } },
          vertexShader: `
        varying vec3 p,n;
        void main(){vec4 a=modelMatrix*vec4(position,1.);
          n=normal;p=a.xyz;
          gl_Position=projectionMatrix*viewMatrix*a;}`,
          fragmentShader:
            environment +
            `
          varying vec3 p,n;
          void main(){
            vec3 v=normalize(p-cameraPosition);
            vec3 N=normalize(n);
            float f=pow(1.-abs(dot(v,N)),3.);
            vec3 ray=reflect(v,N);
            float ridge=.014*sin(p.x*6.45+p.y*.9)+.008*sin(p.z*4.14);
            // Shallow waves in blown panes break up continuous highlights.
            float distortion=sin(p.y*7.26+.27*sin(3.42*p.z+p.x))*.004;
            ray.y+=ridge+distortion;
            ray.x+=.006*sin(dot(p,vec3(3.25,.41,2.84)));
            vec2 segment=floor(vec2(p.x+p.z*.5,p.y)*vec2(1.97,1.51));
            float shift=fract(sin(dot(segment,vec2(51.23,74.2)))*137.12);
            ray.x+=(shift-.5)*.021;
            vec3 color=atmosphere(ray);
            color=mix(vec3(.09,.198,.225),color,.37+f*.61);
            color*=.944+.101*shift;
            if(abs(p.x)>12.){
              color=mix(color,atmosphere(normalize(ray+vec3(.0,.42,.0))),.48);
              f=.58;
            }
            gl_FragColor=vec4(color,.254+.47*f);
            #include <colorspace_fragment>
          }`,
        }),
      )
      panes.renderOrder = 1
      root.add(panes)
    },
  }
}

// Water is rendered in the depth-tested live pass with the residents. This
// preserves motion without tracing and redrawing the whole house per frame.
export function fountains(T, texture) {
  const fountain = new T.Group()
  const time = { value: 0 }
  const basin = basinWater(T, texture, time, environment)
  for (const d of [-1, 1]) {
    const pool = new T.Mesh(new T.CircleGeometry(1.96, 60), basin.material)
    pool.rotation.x = -pi / 2
    pool.position.set(5.85 * d, 0.576, 71.4)
    fountain.add(pool)
    basin.pools.push(pool)
  }
  // Each rim nozzle feeds a tapering swept tube. The stream and the
  // detached droplets use the same ballistic path, with gravity in m/s².
  // Rings begin at the lip and close on the real water plane.
  const streamMesh=new T.BufferGeometry()
  const verts=[], normals=[], rivulets=[], elements=[]
  const axial=20,sides=5
  for (const d of [-1,1]) for(let i=0;i<14;i++){
    const a=i*pi/7
    const duration=Math.sqrt(2*(4*.63+1.52-.58)/9.81)
    const phases=a*6.3
    const base=verts.length/3
    for(let j=0;j<=axial;j++){
      const t=j/axial
      const dr=1.09,dy=4*.63-9.81*(duration**2)*t
      const norm=Math.hypot(dr,dy)
      const radius=.023*Math.sqrt(1.6/norm)*(1-.66*t*t)
      const r=.32+t*dr
      const y=1.52+4*.63*t-4.905*(duration*t)**2
      for(let k=0;k<sides;k++){
        const angle=k*2*pi/sides
        const nx=cos(angle)*(-dy/norm)*cos(a)-sin(angle)*sin(a)
        const ny=cos(angle)*dr/norm
        const nz=cos(angle)*(-dy/norm)*sin(a)+sin(angle)*cos(a)
        verts.push(5.85*d+r*cos(a)+radius*nx,y+radius*ny,71.4+r*sin(a)+radius*nz)
        normals.push(nx,ny,nz)
        rivulets.push(phases,t)
        if(j<axial){
          const u=base+j*sides+k,v=base+j*sides+(k+1)%sides
          elements.push(u,v,u+sides,v,v+sides,u+sides)
        }
      }
    }
  }
  streamMesh.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  streamMesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  streamMesh.setAttribute('rivulet',new T.Float32BufferAttribute(rivulets,2))
  streamMesh.setIndex(elements)
  const flow = new T.Mesh(streamMesh,new T.ShaderMaterial({
    uniforms:{time,sky:{value:texture}},
    side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    vertexShader:`attribute vec2 rivulet;
      varying vec2 v; varying vec3 n,p;
      void main(){
        v=rivulet; n=normal; p=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:environment+`
      varying vec2 v; varying vec3 n,p;
      uniform float time;
      void main(){
        vec3 view=normalize(p-cameraPosition);
        vec3 normal=normalize(n+vec3(.051*sin(109.*v.y-115.*time),0.,.065*cos(86.*v.y-time*78.)));
        vec3 incident=reflect(view,normal);
        float reflectivity=pow(1.-abs(dot(normal,view)),3.);
        float glint=pow(max(dot(incident,normalize(vec3(-.53,.83,-.84))),0.),28.);
        vec3 reflection=atmosphere(incident);
        float stream=.5+.5*cos(90.*(v.y-time*1.19)+v.x);
        vec3 c=mix(vec3(.45,.63,.68),reflection,.7)+vec3(.88,.85,.78)*glint;
        gl_FragColor=vec4(c,(.32+.34*reflectivity+.27*stream)*(1.-v.y*.45));
        #include <colorspace_fragment>
      }`
  }))
  fountain.add(flow)
  const jets = new T.BufferGeometry()
  const pos = [],
    flight = []
  for (const d of [-1, 1])
    for (let j = 0; j < 18; j++) {
      const a = j < 14 ? (j*pi)/7 : (j-14)*pi/2
      for (let i = 0; i < 84; i++) {
        const stem = j >= 14
        const spread = (stem ? .017 : .006) * (1 + (i % 3))
        pos.push(
          5.85 * d + cos(a) * (stem ? 0.01 : 0.32) + sin(i * j) * spread,
          stem ? 2.25 : 1.52,
          71.4 + sin(a) * (stem ? 0.01 : 0.32) + cos(i + j) * spread,
        )
        flight.push(a, i / 84 + j * 0.034, stem ? 1 : 0)
      }
    }
  jets.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  jets.setAttribute('flight', new T.Float32BufferAttribute(flight, 3))
  const drops = new T.Points(
    jets,
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      vertexShader: `
    uniform float time;attribute vec3 flight;
    varying float opacity,stretch; varying vec2 axis;
    void main(){
      float a=flight.x,k=flight.z;
      vec3 p=position;
      float variation=sin(dot(flight.xy,vec2(42.793,48.39)))*.86;
      float h=mix(.63,1.78,k)*(1.+variation*(.078+.088*k));
      float target=mix(.58,2.1,k);
      float duration=sqrt(2.*(4.*h+p.y-target)/9.81);
      float t=fract(flight.y+time/duration);
      p.y+=4.*h*t-4.905*t*t*duration*duration;
      p.xz+=vec2(cos(a),sin(a))*t*mix(1.09,.38,k)+t*t*vec2(.071,.038)*variation;
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      // Differentiate the ballistic trajectory in view space so fast drops
      // leave fine streaks and the spray rounds off at the top of its arc.
      vec2 speed=vec2(cos(a),sin(a))*mix(1.09,.38,k)+2.*t*vec2(.071,.038)*variation;
      vec3 v=mat3(modelViewMatrix)*vec3(speed.x,4.*h-9.81*t*duration*duration,speed.y);
      vec2 travel=v.xy-view.xy*v.z/min(-.01,view.z);
      axis=normalize(travel+vec2(.00001,0.));
      stretch=smoothstep(.35,3.1,length(travel));
      gl_PointSize=clamp((15.+17.*k+variation*4.)/max(1.,-view.z),1.35,9.);
      opacity=.41+.15*variation+.2*t;
    }`,
      fragmentShader: `
    varying float opacity,stretch; varying vec2 axis;
    void main(){
      vec2 q=vec2(gl_PointCoord.x-.5,.5-gl_PointCoord.y);
      vec2 ellipse=vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x))*(1.2+1.13*stretch));
      float a=1.-smoothstep(.12,.5,length(ellipse));
      gl_FragColor=vec4(.86,.936,.985,a*opacity);
      #include <colorspace_fragment>
    }`,
    }),
  )
  drops.frustumCulled = false
  fountain.add(drops)
  return { fountain, time, reflect: basin.reflect }
}
