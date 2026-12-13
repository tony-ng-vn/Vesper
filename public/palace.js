import { drawknobs, score } from './organ.js'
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
  // Turn one continuous section so the edges of mouldings meet. Sections
  // run up the outside, across the lip and then down the inner wall.
  function turned(section, cuts) {
    const geo = new T.LatheGeometry(section.map(([r, h]) => new T.Vector2(r, h)), cuts)
    if (section.some(([r]) => r === 0)) {
      // A fan has one triangle per cut at the pole. Omit its collapsed
      // neighbour so the sunlight exporter sees no zero-area primitive.
      const keep = [], ids = geo.index.array
      for (let i = 0; i < ids.length; i += 3)
        if (section[ids[i] % section.length][0]) keep.push(ids[i], ids[i + 1], ids[i + 2])
      geo.setIndex(keep)
    }
    return geo
  }
  function turn(x, z, section, color, finish = 0, cuts = 24) {
    add(turned(section, cuts), x, 0, z, 1, 1, 1, color, finish)
  }
  const zinc = 0x34595b,
    copper = 0x966b40,
    chalk = 0xd8c6a6,
    green = 0x32462c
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
  // Sweep a closed rectangular casting along the curve. Each face keeps
  // a crisp arris and shared longitudinal vertices. This avoids the
  // overlapping rod ends and shimmering seams of a segmented arch.
  const castings = new Map()
  function arch(x, y, z, r, thickness, depth, color = iron, count = 32, from = 0, to = pi) {
    const key = [r, thickness, depth, count, from, to].join()
    // Treat narrow applied bands as trim by their billet length. The
    // larger structural ribs are measured as single continuous spans.
    const length = r * (to - from) / (thickness < .09 && r < 2.4 ? count : 1)
    let g = castings.get(key)
    if (!g) {
      const p = [], n = [], idx = []
      const contour = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
      let previous = 0
      const closed = to - from === 2 * pi
      for (let i = 0; i <= count; i++) {
        const t = from + i * (to - from) / count
        const c = cos(t), s = sin(t)
        const put = j => {
          const [a, b] = contour[j % 4]
          const radius = r + a * thickness / 2
          p.push(c * radius, s * radius, b * depth / 2)
        }
        const base = p.length / 3
        for (let j = 0; j < 4; j++) {
          const k = p.length / 3
          const normal = [[0, 0, 1], [-c, -s, 0], [0, 0, -1], [c, s, 0]][j]
          put(j)
          put(j + 1)
          n.push(...normal, ...normal)
          const q = previous + j * 2
          if (i) idx.push(q, k, q + 1, q + 1, k, k + 1)
        }
        previous = base
        if (!closed && (i === 0 || i === count)) {
          const k = p.length / 3
          const d = i ? -1 : 1
          for (let j = 0; j < 4; j++) {
            put(j * d + 4)
            n.push(d * s, -d * c, 0)
          }
          idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
        }
      }
      g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
      g.setIndex(idx)
      g.scale(1 / length, 1 / thickness, 1 / depth)
      castings.set(key, g)
    }
    add(g, x, y, z, length, thickness, depth, color, 1)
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
        arch(x, 2.61, z - 0.26, 0.93, 0.1, 0.15, frame, 12)
        for (const d of sides) rod(x + d * 0.935, 1.52, z - 0.256, 0.094, 2.28, 0.14)
        if (j) column(x - side * 1.153, z + 0.15, 4.1, 0.153)
        for (let k = 0; k < 4; k++) {
          const p = x + (0.58 * k - 0.87)
          rod(p, y + 0.616, z + 0.39, 0.036, 0.99, 0.046)
          rod(p, y + 0.635, z + 0.42, 0.321, 0.321, 0.042, k % 2 === 0 ? frame : gold, pi / 4)
          rod(p, y + 0.635, z + 0.456, 0.23, 0.23, 0.037, blue, pi / 4)
        }
      }
    }
    for (const d of sides) column(d * 2.56, z + 0.16, 4.954, 0.25)
    arch(0, 2.43, z + 0.14, 2.57, 0.23, 0.28, gold)
    arch(0, 2.43, z + 0.12, 2.76, 0.12, 0.39, iron)
    rod(0, 5.18, z, 5.42, 0.4, 0.34, iron)
    if (outer) porch(z)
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
      for (let j = 0; j < 4; j++) arch(side * (7.99 + j * 1.08), 6.98, z, 0.512, 0.035, 0.122, gold, 8)
    }
    for (const [radius, w, c] of [
      [r, 0.26, iron],
      [r - 0.29, 0.09, gold],
      [r - 0.69, 0.1, iron],
      [r - 1.39, 0.043, iron],
      [r - 3.22, 0.069, frame],
      [r - 5.01, 0.064, gold],
    ])
      arch(0, eave, z + 0.125, radius, w, 0.2, c, 40)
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
    // Set the lower lights between the actual mullions, leaving the
    // aperture above the arch open as far as the transom.
    const studs = [0, .88, 1.76, 2.64, 3.52, 4.4, 5.28, 6.16, 7.04,
      7.64, 8.43, 9.22, 10.01, 10.8, 11.59, 12]
    for (const d of sides) {
      for (let j = 1; j < studs.length; ++j) {
        const x = d * studs[j - 1], end = d * studs[j]
        const stops = j <= 3 ? [5.36, 6.62, eave] : [4.4, 5.44, 6.62, eave]
        for (let i = 1; i < stops.length; ++i) {
          const from = stops[i - 1], to = stops[i]
          glass.panel([[x, from, z], [end, from, z], [end, to, z], [x, to, z]])
        }
      }
    }
    // Concentric panes follow the clock spokes. The opaque clock body
    // occupies the inner 1.6 metres.
    const hoops = [1.58, r - 5.01, r - 3.22, r - 1.39, r - .69, r]
    for (let i = 0; i < 24; i++) {
      const a = i * pi / 24, b = (i + 1) * pi / 24
      const at = (h, theta) => [h * cos(theta), eave + h * sin(theta), z]
      for (let j = 1; j < hoops.length; ++j)
        glass.panel([at(hoops[j - 1], a), at(hoops[j - 1], b), at(hoops[j], b), at(hoops[j], a)])
    }
  }
  function porch(z) {
    // The soffit runs between the two faces of the south gate. Neither
    // the iron reveal nor the glass above it intrudes into the opening.
    arch(0, 2.43, z - .27, 2.519, .138, 1.151, blue)
    arch(0, 2.43, z + .323, 2.607, .058, .084, copper)
    arch(0, 2.43, z - .853, 2.621, .13, .16, frame)
    for (const d of sides) {
      rod(d * 2.598, 1.233, z - .273, .197, 2.454, 1.12)
      rod(d * 2.626, 2.411, z - .258, .32, .111, 1.19, copper)
      // Framed oil lanterns on projecting knee brackets. The upper
      // plate bears against the column, clear of the pedestrian route.
      const x = d * 2.56, p = z + .952
      rod(x, 3.926, z + .61, .108, .094, .879)
      box(x, 3.767, z + .598, .071, .072, .694, frame, 1)
      cyl(x, 3.782, p, .046, .303, frame, 1, 8)
      cyl(x, 3.59, p, .282, .187, zinc, 1, 8, .274)
      cyl(x, 3.487, p, .284, .049, copper, 1, 8)
      cyl(x, 3.19, p, .172, .562, 0xf4c584, 3, 8, 1.28)
      for (let j = 0; j < 8; ++j) {
        const a = j * pi / 4
        rod(x + .208 * sin(a), 3.194, p + .208 * cos(a), .029, .582, .027, iron)
      }
      cyl(x, 2.907, p, .247, .066, copper, 1, 8)
      cyl(x, 2.825, p, .061, .116, zinc, 1, 8, 3.83)
      ball(x, 2.764, p, .065, gold)
      glow(x, 3.202, p, 1.944, 0xffc76c, .164)
      // A gutter follows the nave spring line, draining down the joint
      // between portico bays into a bronze boot at the paving.
      const pipe = d * 7.482
      rod(d * 7.582, 7.71, z + .37, .316, .194, .44, zinc)
      cyl(pipe, 7.539, z + .529, .099, .246, copper, 1, 10, 1.788)
      cyl(pipe, 3.859, z + .529, .082, 7.141, zinc, 1, 12)
      for (const h of [.611, 2.373, 4.286, 5.427, 7.395]) {
        cyl(pipe, h, z + .529, .116, .087, frame, 1, 10)
        rod(pipe, h, z + .343, .125, .098, .273)
      }
      cyl(pipe, .265, z + .529, .143, .531, frame, 1, 12, .77)
      for (let j = 0; j < 4; ++j) {
        const bay = d * (3.9 + j * 2.31)
        box(bay, .46, z - .183, 2.027, .121, .354, chalk)
        rod(bay, .552, z - .227, 1.962, .084, .238, zinc)
        rod(bay, 2.619, z - .221, 1.947, .077, .162, frame)
        for (let k = 1; k <= 5; k++) {
          const a = k * pi / 6
          rod(bay + .452 * cos(a), 2.626 + .452 * sin(a), z - .176,
            .896, .028, .048, copper, a)
        }
        cyl(bay, 2.625, z - .143, .136, .063, frame, 1, 12, 1, pi / 2)
      }
      rod(d * 7.312, 4.014, z + .303, 9.367, .127, .142, blue)
    }
    // A drain laid across the threshold ends before the two jambs.
    box(0, .005, z, 3.854, .014, .194, frame, 1)
    for (let j = -24; j <= 24; ++j)
      rod(j * .078, .013, z, .04, .008, .143, 0x1b211f)
  }

  function arcade(d) {
    // Cast spandrels carried by the same 2.963 m grid as the roof ribs.
    // The quarter braces return under the balcony instead of hovering
    // in front of the column heads.
    place(d * archRadius, 0, pi / 2)
    rod(0, 4.134, 0, 23.82, .135, .249, blue)
    for (let j = -4; j < 4; ++j) {
      const c = (j + .5) * 2.963
      arch(c, 2.764, 0, 1.365, .114, .164, iron, 16)
      arch(c, 2.764, -d * .093, 1.372, .046, .044, copper, 16)
      for (const k of sides) {
        const pier = c + k * 1.4815
        rod(pier - k * .209, 2.772, 0, .291, .144, .209)
        rod(pier - k * .277, 3.939, 0, .071, .39, .141, zinc)
        arch(c + k * 1.039, 3.896, 0, .172, .058, .099, frame, 10, 0, 2 * pi)
        for (let n = 0; n < 4; n++) {
          const a = (n + .5) * pi / 2
          const x = c + k * .62 + .251 * cos(a)
          rod(x, 4.86 + .251 * sin(a), 0, .055, .508, .062, frame, a)
        }
      }
    }
    reset()
  }

  function canopy() {
    // The outer pleat stays inside the 7.22 m inner truss. The fabric is
    // gathered onto a short rail over the first free bay of the nave.
    const points = [], folds = [], hem = [], edging = []
    const segments = 264, rails = 8
    for (let i = 0; i <= segments; i++) {
      const q = 2 * i / segments - 1
      const wave = cos(pi * 36 * q)
      const scallop = .113 * (1 - cos(pi * 6 * q))
      const drop = 10.03 + .216 * q * q + .058 * wave - scallop
      for (let j = 0; j <= rails; ++j) {
        const t = j / rails
        const x = 6.676 * q * (.048 + .952 * t)
        const y = 14.763 * (1 - t) + drop * t - .794 * sin(pi * t)
        const z = -8.628 - 2.705 * t + .617 * sin(pi * t) + (.029 + .131 * t) * wave
        const n = points.length / 3
        points.push(x, y, z)
        if (i && j) folds.push(n - rails - 2, n - rails - 1, n - 1, n - 1, n - rails - 1, n)
        if (j < rails) continue
        const k = hem.length / 3
        hem.push(x, y + .018, z + .014, x, y - .102, z + .031)
        if (i) edging.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
    const cloth = (vertices, indices, tint, finish) => {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      g.setIndex(indices)
      g.computeVertexNormals()
      add(g, 0, 0, 0, 1, 1, 1, tint, finish)
    }
    cloth(points, folds, 0xb18357, 4)
    cloth(hem, edging, gold, 1)
    rod(0, 14.783, -8.59, .829, .172, .154, frame)
    cyl(0, 14.782, -8.47, .215, .133, gold, 1, 16, 1, pi / 2)
    for (const d of sides) {
      rod(.236 * d, 14.794, -8.789, .081, .115, .415)
      rod(.236 * d, 14.898, -8.89, .081, .314, .116)
    }
    rod(0, 9.974, -11.454, 13.51, .128, .223, frame)
    // A high fanlight carries daylight behind the canopy. The solid back
    // of the case stops below the circular vault and the aisle roofs.
    box(0, 6.179, -11.64, 23.86, 3.084, .327, 0x835339, 2)
    box(0, 8.914, -11.638, 13.556, 2.439, .327, 0x5e3722, 2)
    for (let i = 0; i < 32; ++i) {
      const a = pi * i / 32, b = pi * (i + 1) / 32
      glass.panel([
        [0, eave, -11.875],
        [archRadius * cos(a), eave + archRadius * sin(a), -11.875],
        [archRadius * cos(b), eave + archRadius * sin(b), -11.875],
      ])
      if (i % 2 === 0)
        rod(3.788 * cos(a), eave + 3.788 * sin(a), -11.84, 7.572, .067, .104, iron, a)
    }
    arch(0, eave, -11.834, 6.362, .058, .131, frame)
  }

  function manuals(x) {
    // The complete bank supplies the physical dimensions for travel.
    // That keeps the keyboard intact at arm's length, including in motion.
    function bank(part, centres, color, finish) {
      const vertices = [], normals = [], indices = []
      const attr = part.attributes
      for (const [u, h, z] of centres) {
        const base = vertices.length / 3
        for (let i = 0; i < attr.position.count; i++)
          vertices.push(u + attr.position.getX(i), h + attr.position.getY(i), z + attr.position.getZ(i))
        normals.push(...attr.normal.array)
        for (const j of part.index.array) indices.push(j + base)
      }
      const row = new T.BufferGeometry()
      row.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      row.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
      row.setIndex(indices)
      row.computeBoundingBox()
      const c = row.boundingBox.getCenter(new T.Vector3())
      const d = row.boundingBox.getSize(new T.Vector3())
      row.translate(-c.x, -c.y, -c.z).scale(1 / d.x, 1 / d.y, 1 / d.z)
      add(row, x + c.x, c.y, c.z, d.x, d.y, d.z, color, finish)
    }
    const walnut = 0x45211a, ebony = 0x1d1411
    box(x, .42, -9.826, 1.731, .84, .362, oak, 2)
    box(x, .429, -9.621, 1.476, .764, .069, 0x291619, 2)
    rod(x, .803, -9.391, 1.59, .045, .634, copper)
    const pins = [], sockets = [], stops = [], tips = []
    for (const d of sides) {
      const a = x + d * .752
      box(a, .775, -9.579, .145, 1.535, .811, oak, 2)
      rod(a, .797, -9.15, .067, 1.461, .057, frame)
      for (const h of [.127, .747, 1.423])
        box(a, h, -9.501, .176, .065, .714, walnut, 2)
      box(x + d * .567, 1.189, -9.602, .231, .699, .375, walnut, 2)
      rod(x + d * .453, 1.175, -9.409, .021, .682, .055, copper)
      for (let j = 0; j < 4; ++j) {
        const u = d * .567, y = 1.031 + .126 * j
        sockets.push([u, y, -9.406])
        pins.push([u, y, -9.334])
        stops.push([u, y, -9.274])
        tips.push([u, y, -9.242])
      }
    }
    bank(new T.CylinderGeometry(.036, .041, .041, 12).rotateX(pi / 2), sockets, gold, 1)
    bank(new T.CylinderGeometry(.013, .016, .116, 8).rotateX(pi / 2), pins, ebony, 2)
    bank(new T.CylinderGeometry(.031, .027, .057, 14).rotateX(pi / 2), stops, copper, 1)
    bank(new T.CylinderGeometry(.023, .026, .014, 14).rotateX(pi / 2), tips, chalk, 2)
    // A 61-key compass, C to C. Natural centres are 23.5 mm apart.
    // The two manuals step back to expose the lower row of sharps.
    const ivory = [], sharps = [], pedals = [], toes = []
    const black = i => i % 7 !== 2 && i % 7 !== 6
    for (let m = 0; m < 2; m++) {
      const h = .845 + m * .082, z = -9.301 - m * .15
      box(x, h, z, .91, .067, .303, 0x261a14, 2)
      for (let j = 0; j < 36; j++) {
        const X = (j - 17.5) * .0235
        ivory.push([X, h + .043, z + .067])
        if (j < 35 && black(j)) sharps.push([X + .01175, h + .061, z + .035])
      }
      for (const d of sides) box(x + d * .441, h + .057, z, .034, .053, .309, oak, 2)
    }
    for (let j = 0; j < 19; ++j) {
      pedals.push([(j - 9) * .059, .062, -9.326])
      if (black(j) && j < 18) toes.push([(j - 8.5) * .059, .091, -9.535])
    }
    bank(new T.BoxGeometry(.0222, .022, .164), ivory, 0xead4a8, 2)
    bank(new T.BoxGeometry(.0124, .016, .095), sharps, ebony, 2)
    bank(new T.BoxGeometry(.049, .106, .654), pedals, 0xaf8557, 2)
    bank(new T.BoxGeometry(.032, .132, .236), toes, walnut, 2)
    box(x, .053, -9.269, 1.166, .086, .631, walnut, 2)
    // Open music desk. Place the music against a real tilted stand to
    // keep its edges and its shadow attached when viewed from either side.
    box(x, 1.551, -9.824, 1.703, .079, .493, oak, 2)
    rod(x, 1.544, -9.571, 1.682, .023, .021, copper)
    rod(x, 1.068, -9.464, .903, .043, .183, copper)
    const angle = -.228
    add(new T.BoxGeometry(), x, 1.301, -9.555, .878, .507, .06, walnut, 2, angle)
    add(new T.BoxGeometry(), x, 1.29, -9.513, .631, .406, .034, 0xb7986e, 2, angle)
    if (typeof document !== 'undefined') {
      tex.firstLight ??= firstLight(T)
      const { music, faces } = tex.firstLight.userData
      decal(tex.firstLight, x, 1.2945, -9.4912, .613, .39, angle, 0xdfd1bb, 1, false, music)
      // A millimetre above each disc. Only the lettering and ring cover
      // the shaded porcelain, batched with the sheet music.
      tips.forEach(([u, y, z], i) =>
        decal(tex.firstLight, x + u, y, z + .008, .044, .044, 0, 0xffffff, 1, false, faces[i]),
      )
    }
  }

  let pipeShell
  function pipes(k, w, x, foot, height) {
    // A tapered foot meets each languid at the lower lip. The dark
    // mouth and rolled top rim remain legible down the centre aisle.
    const pitch = w / 14.64
    for (let j = -6; j <= 6; ++j) {
      const X = x + j * pitch
      const q = k % 2 === 0 ? Math.abs(j) : 6 - Math.abs(j)
      const length = height - foot - .498 - q * .172
      const z = -9.503 + .169 * cos(j * .368)
      const r = pitch * (.46 - q * .013)
      const lip = foot + .427 + .102 * (1 - .165 * q)
      const start = lip + .082
      cyl(X, (start + foot + length) * .5, z, r, foot + length - start, silver, 1, 12)
      cyl(X, (foot + lip) * .5, z, r * .438, lip - foot + .012, 0x9b8f7e, 1, 10, 2.26)
      add(pipeShell, X, lip + .041, z, r, .089, r, silver, 1)
      rod(X, lip + .039, z + .62 * r, 1.463 * r, .088, .038, 0x102124)
      cyl(X, lip, z, r * 1.073, .035, copper, 1, 10)
      cyl(X, foot + length, z, r * 1.074, .038, gold, 1, 10)
      rod(X, start + .004, z + .845 * r, 1.367 * r, .036, .031, 0xdbd4bd)
    }
    box(x, foot + .169, -9.51, w, .079, .59, 0x713f25, 2)
    rod(x, foot + .182, -9.207, w, .026, .038, gold)
  }

  function nave() {
    pipeShell = new T.CylinderGeometry(1, 1, 1, 10, 1, true, .636, 2 * pi - 1.272)
    // Repeated three metre truss bays share the spring line of both gables.
    const r = archRadius
    for (let j = -4; j <= 4; j++) {
      const z = j * 2.963
      arch(0, eave, z, r, 0.16, 0.21, iron)
      arch(0, eave, z, r - 0.38, 0.064, 0.125, gold)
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
        ], 8, 1)
      }
    }
    for (let d of sides) {
      glass.panel([
        [d * r, eave, -11.9],
        [d * 12, eave, -11.9],
        [d * 12, eave, 11.9],
        [d * r, eave, 11.9],
      ], 7, 8)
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
        rod(0, 6.528, .189, 1.166, .074, .08, gold)
        rod(0, 6.535, .097, .085, .108, .221, frame)
        reset()
      }
    }
    gallery(11.58, true)
    gable(11.84)
    place(0, 11.79, pi)
    cyl(0, eave, .009, 1.327, .145, blue, 1, 32, 1, pi / 2)
    cyl(0, eave, 0.15, 1.59, 0.19, frame, 1, 48, 1, pi / 2)
    decal(tex.clock, 0, eave, 0.253, 2.94, 2.94)
    ring(0, eave, 0.271, 1.477, 0.057, gold)
    // The return sign sits on the inner face of the portal, clear of
    // the casting when approached from below at a guest's eye height.
    for (const d of sides) rod(1.29 * d, 5.279, .689, .088, .169, 1.28, frame)
    rod(0, 5.394, 1.31, 3.36, .571, .102, frame)
    decal(sign('SOUTH GARDENS'), 0, 5.394, 1.369, 3.296, .516)
    for (const d of sides)
      for (let j = 0; j < 4; j++) {
        const x = d * (3.9 + j * 2.31)
        box(x, 1.91, 1.01, 1.94, 3.53, 0.098, oak, 2)
        decal(tex.ice, x, 2.06, 1.08, 1.69, 3.1)
        for (let a = -2; a <= 2; a++) rod(x + a * 0.365, 1.92, 1.108, 0.036, 2.71, 0.074)
        for (let h of [0.64, 1.68, 2.69]) rod(x, h, 1.102, 1.87, 0.05, 0.09)
        arch(x, 2.67, 1.12, 0.938, 0.106, 0.157, frame, 16)
        column(x - d * 1.151, 1.16, 4.33, 0.146)
      }
    reset()
    for (const d of sides) {
      place(0, 0, (d * pi) / 2)
      gallery(-11.28)
      box(0, 5.993, -11.84, 24, 3.756, 0.22, limestone)
      for (const x of [-10.37, -8.24, -6.11, -3.98, -1.85, 1.85, 3.98, 6.11, 8.24, 10.37]) {
        decal(tex.window, x, 6.08, -11.64, 1.91, 3.11)
        for (const d of sides) rod(x + d * .975, 6.085, -11.661, .094, 3.206, .21)
        for (const h of [4.58, 6.14, 7.53]) rod(x, h, -11.6, 2.1, 0.05, 0.05)
        rod(x, 6.12, -11.6, 0.06, 3.02, 0.11)
        arch(x, 6.88, -11.55, 0.91, 0.059, 0.11, frame, 10)
      }
      for (const k of sides) rod(k * 1.529, 5.139, -11.117, .122, .213, .332, copper)
      rod(0, 5.15, -10.929, 3.815, .664, .082, frame)
      // At eye level the balcony floor masks the far lintel.
      // The 112 mm enamel frame seats directly on the inner fascia.
      decal(sign(d > 0 ? 'Clock Court' : 'The Mint'), 0, 4.17, -7.385, 2.874, .452)
    }
    reset()
    canopy()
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
    arch(0, 2.44, -10.11, 2.65, 0.19, 0.28, gold)
    for (let k = -3; k <= 3; k++) {
      const x = k * 2.052,
        w = k === 0 ? 2.114 : 1.917
      const height = [11.48, 9.56, 10.68, 8.94][Math.abs(k)]
      const foot = 4.92 - Math.abs(k) * 0.08
      box(x, (height + foot) * 0.5, -10.22, w, height - foot, 0.94, 0x381f1c, 2)
      pipes(k, w, x, foot, height)
      for (const a of sides) {
        const X = x + a * w * 0.5
        box(X, (height + foot) * 0.5, -9.58, 0.19, height - foot, 0.67, oak, 2)
        rod(X, (height + foot) * 0.5, -9.233, 0.058, height - foot, 0.06, gold)
        ball(X, height + 0.16, -9.59, 0.148, gold)
      }
      for (const y of [foot - 0.18, foot - 0.021, height - 0.14, height]) {
        box(x, y, -9.684, w + 0.18, 0.119, 1.22, y === height ? oak : gold, y === height ? 2 : 1)
      }
      arch(x, height - 0.73, -9.221, w * 0.425, 0.082, 0.14, gold, 16)
    }
    rod(0, 4.72, -9.056, 2.991, .57, .112, frame)
    decal(sign('CARD SALON'), 0, 4.72, -8.99, 2.92, 0.51)
    for (const d of sides) {
      for (const k of sides) rod(d * 9.84 + k * .584, 7.682, -10.73, .093, .102, 1.982)
      rod(d * 9.84, 7.665, -9.781, 1.588, .087, .074, gold)
      decal(tex.banner, d * 9.84, 5.689, -9.764, 1.43, 3.941)
      glow(d * 8.68, 7.63, -9.19, 6.2, 0xffdc9e, 0.29)
      palm(9.62 * d, -8.7, 1.12, true)
    }
    manuals(-5.509)
    // Coloured panels, carved crest and cornice on the organ's solid case.
    for (const d of sides) {
      for (let h of [0.38, 0.69, 4.07, 4.24])
        box(d * 7.09, h, -9.98, 8.61, 0.11, 0.14, h === 0.69 ? gold : oak, h === 0.69 ? 1 : 2)
      for (let i = 0; i < 6; i++) {
        const x = d * (3.3 + i * 1.46)
        arch(x, 3.393, -10.102, 0.632, 0.068, 0.083, frame, 12)
        for (const h of [1.28, 1.39, 3.65, 3.725]) rod(x, h, -10.124, 1.194, 0.036, 0.064, gold)
        for (let j = 0; j < 5; j++) rod(x + (j - 2) * 0.218, 1.821, -10.119, 0.063, 0.701, 0.091, frame)
        for (const y of [2.737, 3.113]) ball(x, y, -9.995, 0.043, gold)
      }
    }
    for (let j = -4; j <= 4; j++) {
      const x = j * 2.052
      const height = [11.48, 9.56, 10.68, 8.94, 7.5][Math.abs(j)]
      if (Math.abs(j) < 4) {
        for (let k of sides) {
          const u = x + k * 0.785
          rod(u, height + 0.15, -9.355, 0.143, 0.604, 0.157, frame)
          cyl(u, height + 0.48, -9.34, 0.116, 0.4, gold, 1, 8, 0.048)
        }
        arch(x, height - 0.18, -9.233, 0.738, 0.076, 0.104, oak, 18)
        arch(x, height - 0.18, -9.217, 0.632, 0.042, 0.084, gold, 18)
        for (let t = 0; t < 9; t++) {
          const a = ((t + 0.5) * pi) / 9
          rod(x + 0.451 * cos(a), height - 0.148 + 0.451 * sin(a), -9.202, 0.388, 0.036, 0.052, gold, a)
        }
        ball(x, height - 0.118, -9.184, 0.145, gold)
      }
    }
    for (const side of sides) arcade(side)
    for (const d of sides) {
      box(d * 1.97, 0.013, 0, 0.052, 0.014, 23.6, gold, 1)
      box(d * 2.043, 0.014, 0, 0.021, 0.017, 23.6, gold, 1)
    }
  }
  // Narrow leaflets bend down along each radial frond. They share one mesh.
  function palm(x, z, scale, compact = false) {
    cyl(x, 0.454 * scale, z, 0.4 * scale, 0.87 * scale, limestone, 0, 14, 1.35)
    for (const y of [0.14, 0.74, 0.9])
      cyl(x, y * scale, z, (0.427 + y * 0.17) * scale, 0.067 * scale, frame, 1, 14)
    cyl(x, 1.29 * scale, z, 0.106 * scale, 1.39 * scale, oak, 2, 9, 0.7)
    const points = [],
      indices = []
    for (let j = 0; j < (compact ? 17 : 19); j++) {
      const a = j * 2.4,
        run = 1.074 + random() * 0.762,
        h = 0.6 + random() * 1.62
      const at = (t, w, bend) => [
        cos(a) * t * run + sin(a) * w,
        1.94 + sin(t * 1.92) * h - 1.21 * t * t - bend,
        sin(a) * t * run - cos(a) * w,
      ]
      for (let k = 0; k < (compact ? 16 : 20); k++) {
        const t = k * (compact ? 1 / 16 : .05)
        for (const d of sides) {
          const w = d * (0.03 + 0.303 * sin(t * pi))
          let n = points.length / 3
          points.push(
            ...at(t, 0, 0),
            ...at(t + (compact ? .067 : .054), 0, 0),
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
    // Four braced legs carry the polygonal lantern. The arms below it
    // pick up the projecting gallery instead of ending on a flat disk.
    box(x, 8.236, z, 2.83, .224, 2.83, limestone)
    for (const d of sides)
      for (const e of sides) rod(x + d * 1.08, 12.579, z + e * 1.08, .175, 8.892, .175)
    for (let side = 0; side < 4; ++side) {
      place(x, z, side * pi / 2)
      for (let j = 2; j < 6; j++)
        for (const d of sides)
          rod(0, 4.88 + j * 2.16, 1.075 + d * .039, .076, 3.064, .076, frame, d * pi / 4)
      for (let j = 2; j < 6; ++j) {
        const y = 3.8 + 2.16 * j
        rod(0, y, 1.09, 2.34, .19, .218)
        if (j < 3) continue
        rod(0, y + .13, 1.108, 2.54, .07, .348, copper)
        rod(0, y + .8, 1.228, 2.51, .059, .06, gold)
        for (let i = -4; i <= 4; ++i) rod(i * .29, y + .473, 1.228, .049, .647, .046)
      }
      for (const d of sides)
        rod(d * 1.35, 16.274, 1.052, .144, 1.002, .206, frame, -d * .64)
    }
    reset()
    place(0, 0, 0, 2.16)
    turn(x, z, [
      [0, 14.46], [1.58, 14.46], [1.86, 14.59], [2.15, 14.64],
      [2.15, 14.81], [1.78, 14.9], [1.78, 16.31], [2.11, 16.45],
      [2.11, 16.55], [1.09, 17.14], [.62, 17.73], [.51, 17.85],
      [.51, 18.05], [.168, 18.42], [0, 18.42],
    ], zinc, 1, 12)
    for (const [y, radius, height] of [
      [14.645, 2.169, .063], [14.876, 1.986, .079], [16.426, 2.041, .077],
      [16.567, 2.172, .07], [17.716, .708, .091], [18.034, .581, .061],
    ]) cyl(x, y, z, radius, height, gold, 1, 12)
    for (let j = 0; j < 12; j++) {
      const a = (j * pi) / 6
      place(x, z, a + pi / 12, 2.16)
      rod(0, 15.644, 1.739, .806, 1.421, .067, blue)
      for (let k = 0; k < 5; k++)
        box(0, 15.068 + k * .268, 1.776, .798, .073, .143, frame, 1)
      rod(.461, 15.654, 1.737, .113, 1.55, .173, copper)
      rod(.462, 15.65, 1.841, .054, 1.414, .042, gold)
    }
    reset()
    cyl(x, 20.759, z, .078, .54, copper, 1, 8)
    ball(x, 20.67, z, .126, gold)
  }

  function terrace() {
    // Continuous coping, tapered stone balusters and piers at the urns.
    const baluster = turned([
      [.118, .238], [.082, .35], [.112, .49], [.052, .724],
      [.106, .804], [.106, .871],
    ], 6)
    const jar = turned([
      [.212, 1.146], [.212, 1.207], [.122, 1.241], [.145, 1.352],
      [.292, 1.433], [.327, 1.538], [.301, 1.657], [.359, 1.687],
      [.359, 1.749], [.285, 1.749], [.264, 1.643],
    ], 12)
    for (const side of [-1, 0, 1]) {
      place(0, 0, side * pi / 2)
      const edge = side ? 10.71 : 10.28
      const mid = .66 * side
      const span = side ? 2.735 : 2.6775
      const start = mid - 4 * span
      box(mid, .1, edge, span * 8, .2, .351, shadowStone)
      box(mid, .218, edge, span * 8, .082, .369, limestone)
      box(mid, .852, edge, span * 8, .07, .295, shadowStone)
      box(mid, .925, edge, span * 8, .101, .422, limestone)
      for (let i = 0; i <= 8; i++) {
        const x = start + span * i
        if (i < 8)
          for (let j = -2; j <= 2; j++)
            add(baluster, x + .5 * span + j * .417, 0, edge, 1, 1, 1, limestone)
        // The south balustrade owns the corner post shared by both runs.
        if (side && (side > 0 ? i === 0 : i === 8)) continue
        box(x, .51, edge, .457, 1.02, .459, limestone)
        box(x, .107, edge, .537, .214, .534, shadowStone)
        box(x, 1.02, edge, .501, .077, .503, frame, 1)
        box(x, 1.103, edge, .591, .105, .588, chalk)
        if (![2, 6].includes(i)) continue
        add(jar, x, 0, edge, 1, 1, 1, shadowStone)
        cyl(x, 1.639, edge, .282, .042, 0x382a1e, 2, 12)
        cyl(x, 1.356, edge, .178, .04, copper, 1, 12)
        const X = side ? side * edge : x
        const Z = side ? -side * x : edge
        for (let j = 0; j < 18; j++) {
          const a = j * 2.39996 + x
          const r = .214 * (j / 18)
          glass.spray?.(X + r * sin(a), 1.62, Z + r * cos(a), .546, .507 - r,
            a, j % 4 ? 2 : 3, .798 + .13 * cos(3 * a), .228 + 1.338 * r)
        }
      }
    }
    reset()
  }

  function basin(x, z) {
    // The water plane is at .576 m. The lip projects 98 mm above it,
    // with a dark wet line down the inside face and a rolled top arris.
    turn(x, z, [
      [2.251, -.004], [2.251, .085], [2.151, .139], [2.151, .196],
      [2.094, .222], [2.063, .412], [2.138, .478], [2.138, .526], [1.9, .526],
    ], shadowStone, 0, 48)
    turn(x, z, [
      [2.091, .499], [2.167, .534], [2.167, .607], [2.115, .658],
      [2.04, .674], [1.975, .664], [1.927, .632], [1.927, .55],
    ], limestone, 0, 48)
    turn(x, z, [[1.925, .609], [1.925, .469], [1.812, .437], [0, .437]], zinc, 1, 48)
    turn(x, z, [[2.102, .386], [2.102, .417], [2.069, .435]], frame, 1, 48)
    // Turned plinth, scrolled basin and tapering finial.
    turn(x, z, [
      [.716, .43], [.716, .643], [.641, .702], [.616, .743],
      [.484, .788], [.448, .868], [.37, 1.041], [.361, 1.146],
      [.396, 1.214], [.574, 1.265], [.828, 1.382], [.891, 1.461],
    ], limestone, 0, 32)
    turn(x, z, [
      [.872, 1.401], [.926, 1.424], [.926, 1.483], [.87, 1.503],
      [.769, 1.478], [.637, 1.439], [.201, 1.439],
    ], copper, 1, 32)
    turn(x, z, [
      [.24, 1.425], [.277, 1.515], [.213, 1.556], [.15, 1.766],
      [.169, 1.86], [.403, 1.989], [.495, 2.09], [.238, 2.115],
      [.108, 2.119], [.098, 2.25], [0, 2.25],
    ], limestone, 0, 24)
    for (const [y, r, height] of [
      [.778, .552, .042], [1.177, .399, .071], [1.55, .247, .053],
      [1.849, .193, .036], [2.065, .501, .051], [2.228, .127, .044],
    ]) cyl(x, y, z, r, height, frame, 1, 24)
    cyl(x, 2.251, z, .047, .006, blue, 1, 12)
    // Aim the 14 bronze orifices along the actual ballistic stream tangents.
    const tilt = Math.atan2(1.09, 2.52)
    for (let j = 0; j < 14; j++) {
      place(x, z, pi / 2 - j * pi / 7)
      cyl(0, 1.474, .3, .039, .117, frame, 1, 8, .79, tilt)
      cyl(0, 1.51, .316, .048, .024, gold, 1, 8, 1, tilt)
      cyl(0, .969, .394, .035, .316, shadowStone, 0, 7, .94, -.302)
    }
    reset()
  }
  function parterre(x, z) {
    // The beds sit below a canted limestone coping. Timber edging and
    // copper scuppers keep the soil inside the planter.
    box(x, .138, z, 5.226, .285, 2.89, shadowStone)
    box(x, .292, z, 4.98, .161, 2.61, 0x3a361c, 2)
    for (const d of sides) {
      box(x, .312, z + d * 1.37, 5.201, .165, .142, limestone)
      box(x + d * 2.536, .309, z, .137, .158, 2.631, limestone)
      box(x, .402, z + d * 1.37, 5.228, .047, .168, chalk)
      box(x + d * 2.535, .401, z, .163, .043, 2.573, chalk)
      for (const hand of sides) {
        rod(x + d * 2.616, .185, z + hand * .763, .049, .131, .201, copper)
        rod(x + d * 2.643, .159, z + hand * .763, .014, .07, .145, blue)
      }
    }
    // A low continuous hedge keeps stems rooted even seen edge-on.
    for (let i = 0; i < 31; ++i) {
      const along = i * .4537
      const u = 2.274 * cos(along), v = 1.051 * sin(along)
      const sprig = .418 + .088 * sin(8 * i + x)
      glass.spray?.(x + u, .341, z + v, .695, sprig, .61 * i, i % 3 ? 2 : 3,
        .901 + .154 * cos(i), .278)
    }
  }

  function bandstand() {
    // A small open bandstand is the visual terminus beyond the rail. The
    // octagon is carried by eight posts on a single stepped footing.
    const z = 30.615
    const top = 4.546
    turn(0, z, [
      [3.889, -.217], [3.889, -.024], [3.64, -.024], [3.64, .132],
      [3.391, .132], [3.391, .287], [3.142, .287], [3.142, .447],
      [2.893, .447], [2.893, .604], [0, .604],
    ], limestone, 0, 8)
    const radius = 2.664
    for (let i = 0; i < 8; i++) {
      reset()
      const a = i * pi / 4
      const x = radius * sin(a), Z = z + radius * cos(a)
      cyl(x, .946, Z, .208, .688, shadowStone, 0, 8)
      cyl(x, 2.909, Z, .121, 3.294, iron, 1, 8, .761)
      cyl(x, 1.254, Z, .227, .114, gold, 1, 8)
      cyl(x, 4.475, Z, .237, .148, copper, 1, 8)
      place(0, z, a + pi / 8)
      const reach = radius * cos(pi / 8)
      rod(0, top, reach, 2.181, .126, .206, zinc)
      arch(0, 3.624, reach, .916, .102, .135, iron, 12)
      if (i !== 3 && i !== 4) {
        rod(0, 1.432, reach, 2.062, .077, .173, copper)
        for (let j = -2; j <= 2; ++j)
          rod(.274 * j, .975, reach, .06, .862, .065)
      }
    }
    reset()
    turn(0, z, [
      [0, 4.582], [3.347, 4.582], [3.347, 4.714], [2.944, 4.891],
      [2.415, 5.213], [2.089, 5.701], [1.714, 6.047], [.72, 6.506],
      [.56, 6.614], [.46, 6.617], [.45, 7.034], [.594, 7.053],
      [.49, 7.167], [.159, 7.498], [0, 7.557],
    ], zinc, 1, 8)
    cyl(0, 4.681, z, 3.401, .087, copper, 1, 8)
    cyl(0, 6.612, z, .681, .118, copper, 1, 8)
    cyl(0, 7.681, z, .041, .486, gold, 1, 6)
    ball(0, 7.877, z, .122, gold)
    for (let i = 0; i < 8; ++i) {
      place(0, z, i * pi / 4)
      rod(0, 6.832, .46, .055, .462, .043, gold)
    }
    reset()
    shadow(0, -.167, z, 10.34, 10.34, .899)
    shadow(3.46, -.165, z + 5.49, 11.6, 11.6, .632)
  }

  function lowerGarden() {
    // The terrace overlooks a lower gravel walk. Its yew hedges break at
    // a central alley aligned with the clock, the bandstand and the nave.
    for (const side of [-1, 0, 1]) {
      place(0, 0, side * pi / 2)
      box(0, -.178, 13.8, 25.47, .052, 2.173, 0x9f9177)
      if (side) box(0, .124, 15.88, 25.65, .639, 1.172, green, 4)
      else for (const d of sides) {
        box(d * 7.424, .128, 15.88, 10.75, .64, 1.172, green, 4)
        box(d * 2.184, -.096, 21.138, .916, .655, 12.23, 0x283e20, 4)
        for (let i = 0; i < 4; i++) {
          const x = d * 3.616, z = 16.613 + i * 3.548
          const h = 2.848 + .602 * cos(5.311 * i)
          cyl(x, h * .477, z, .647, h + .356, 0x243817, 4, 7, .035)
          shadow(x, -.161, z, 4.4, 4.4, .958)
          shadow(x + .832, -.169, z + 1.318, 4.901, 4.901, .654)
          for (let j = 0; j < 26; j++) {
            const a = j * 2.39996
            const f = j / 26, r = .594 * (1 - f * .95)
            glass.spray?.(x + cos(a) * r, -.177 + h * f, z + sin(a) * r,
              .473 + r * 1.468, .682 + r * .64, -a + pi / 2, 1, .674 + .137 * sin(j), .083)
          }
        }
      }
      for (let j = 0; j < 64; ++j) {
        const u = (j - 31.5) * .395
        if (!side && Math.abs(u) < 2) continue
        const x = side ? side * 15.28 : u
        const z = side ? -side * u : 15.28
        glass.spray?.(x, -.17, z, 1.146, .889 + .097 * sin(3 * j),
          side * pi * .5 + .454 * cos(j), 1, .727 + .136 * cos(j * 8), .234)
        glass.spray?.(x, -.172, z, 1.214, .776, j * .71, 2, .696, .367)
      }
    }
    reset()
    box(0, -.174, 21.129, 3.573, .052, 12.511, 0xb5a083)
    bandstand()
    // A low bank rises behind the walk and hides the straight cut of
    // the ground plane between the furthest trunks.
    const points = [], faces = []
    for (let j = 0; j <= 56; ++j) {
      const t = j / 56
      const a = -.205 + t * (pi + .41)
      const h = Math.min(1, j / 4, (56 - j) / 4)
      const rise = h * (1.442 + .384 * cos(6.37 * a) + .289 * cos(11.735 * a))
      for (const [r, y] of [[33, -.21], [39, .41 * rise - .21], [44, rise - .21], [48, 1.484 * rise - .21]]) {
        const k = points.length / 3
        points.push(r * cos(a), y, r * sin(a))
        if (j && k % 4) faces.push(k - 5, k - 1, k - 4, k - 1, k, k - 4)
      }
    }
    const lawn = new T.BufferGeometry()
    lawn.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    lawn.setIndex(faces)
    lawn.computeVertexNormals()
    add(lawn, 0, 0, 0, 1, 1, 1, 0x344a24, 4)
    // Irregular planted horizon beyond the lawn. Keep parallax between
    // the canopies, the nearer forks and the bandstand's open arches.
    for (let j = 0; j < 151; j++) {
      const a = -.061 + j * .0217, r = 42.6 + sin(j * 11) * 2.342
      const h = 4.862 + 1.567 * sin(a * 7.42) + 1.392 * sin(j * 1.056)
      glass.spray?.(r * cos(a), -.19, r * sin(a), 5.42 + 1.542 * sin(a * 6.726),
        h, pi / 2 - a, j % 3 ? 1 : 2, .535 + .109 * cos(3 * j), .256)
    }
  }

  function grove() {
    // Anchor every fork at its tapered limb. The trunks begin 15 mm
    // inside the lawn. Cast the soft canopy along the same sun vector.
    box(0, -.69, 7, 103, 1, 96, 0x526737, 4)
    // Underplant both ends of the rising bank. Each group turns back
    // towards the side elevation, with its first stems below the turf.
    for (const d of sides) {
      for (let i = 0; i < 25; i++) {
        const a = 2.39996 * i, x = 38.467 + 2.312 * cos(a)
        glass.spray?.(d * x, -.197, -11.985 + .563 * i, 4.376 + .584 * cos(i),
          3.136 + 1.814 * sin(.918 * i), d * pi / 2 + .37 * sin(a), i % 2 ? 1 : 2,
          .508 + .084 * sin(3 * a), .194)
      }
    }
    // The lower ends of tapering branches are buried in the trunk,
    // the upper ends vanish in the foliage. No hidden caps are needed.
    const fork = new T.CylinderGeometry(.054, 1, 1, 5, 1, true)
    for (let i = 0; i < 68; i++) {
      const a = -.16 + random() * (pi + .32), dist = 18.1 + random() * 26
      const x0 = cos(a) * dist, z = sin(a) * dist
      const x = Math.abs(x0) < 6 && z < 38 ? Math.sign(x0) * (7.18 + Math.abs(x0)) : x0
      const h = 3.465 + random() * 5.1, r = Math.min(h * (.357 + .215 * random()), 3.526)
      const bark = i % 3 ? 0x4f3927 : 0x36281d
      const trunk = .072 + h * .023
      cyl(x, h * .293 - .205, z, trunk, h * .586, bark, 2, 7, .319)
      shadow(x, -.178, z, 2.457, 2.457, .955)
      const lift = h * .673
      shadow(x + lift * 53 / 83, -.167, z + lift * 84 / 83, 4.463 * r, 4.463 * r, .569)
      for (let k = 0; k < 6; k++) {
        const b = k * 2.39996 + i
        const reach = k ? r * (.371 + random() * .428) : r * .119
        const X = x + cos(b) * reach, Z = z + sin(b) * reach
        const root = h * (.161 + k * .039)
        const Y = root + h * (k ? .063 + random() * .183 : .371)
        const sx = Z - z, sy = Y - root
        add(fork, (x + X) * .5, (Y + root) * .5, (z + Z) * .5,
          trunk * .488, Math.hypot(sy, reach), trunk * .488, bark, 2,
          Math.atan2(sx, sy), 0, Math.atan2(x - X, Math.hypot(sx, sy)))
        for (let q = 0; q < 3; ++q) {
          const az = b + q * pi / 3
          const w = (1.158 + .429 * random()) * r
          glass.spray?.(X, Y - .022, Z, w, w * (k ? .991 : 1.147), az, q || i % 5 ? 0 : 2,
            .417 + .456 * random() + k * .019, random() * .491 - .234)
        }
      }
      if (dist < 32) {
        for (let k = 0; k < 9; k++) {
          const b = k * 2.39996 + i, v = .89 * random()
          glass.spray?.(x + cos(b) * v, -.19, z + sin(b) * v,
            .791 + h * .189, .874 + random(), b, k % 2 ? 2 : 1,
            .477 + .243 * random(), .374)
        }
      }
    }
  }

  function promenadeEdge(d) {
    // Lead the two garden borders cleanly round the door plinths into
    // the existing nave inlay. Its north edge is 20 cm beyond the seam.
    for (const [outer, inner, width, rise, color] of [
      [2.6, 1.97, .052, .02, copper],
      [2.78, 2.043, .021, .0225, frame],
    ]) {
      const p = [], idx = []
      for (let i = -1; i <= 12; ++i) {
        const q = Math.max(i, 0) / 12
        const blend = q * q * (3 - 2 * q)
        const x = d * (outer + (inner - outer) * blend)
        const z = i === -1 ? 10.117 : -9.36 - 2.84 * q
        const w = .061 + (width - .061) * blend
        const y = .024 + (rise - .024) * blend
        const k = p.length / 3
        p.push(x - w / 2, y, z, x + w / 2, y, z)
        if (k) idx.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
      const band = new T.BufferGeometry()
      band.setAttribute('position', new T.Float32BufferAttribute(p, 3))
      band.setIndex(idx)
      band.computeVertexNormals()
      add(band, 0, 0, 0, 1, 1, 1, color, 1)
    }
  }

  function gardens() {
    for (let d of sides) {
      // The side wings share their footprint with the Mint and Clock
      // Court. Carry their lanterns on a roof deck above the 7.85 m
      // indoor ceiling. No iron post belongs in the occupied room below.
      box(d * 23.99, 8.173, -18.5, 24.38, .128, 13.31, zinc, 1)
      tower(d * 19.542, -22.024)
      for (let j = 0; j < 6; j++) {
        let x = d * (13.99 + j * 4.2)
        // A recessed winter garden behind the lower lights. Limit its
        // depth to the existing blind pocket in the perimeter wall.
        box(x, 4.074, -13.084, 4.226, 8.242, .174, iron)
        for (const side of sides) rod(x + 2.014 * side, 4.171, -12.389, .167, 8.196, 1.24)
        for (const y of [1.028, 4.176, 7.919]) rod(x, y, -12.424, 4.181, .145, 1.192, frame)
        box(x, 1.234, -12.516, 3.822, .328, .784, shadowStone)
        rod(x, 1.401, -12.513, 3.896, .047, .807, copper)
        for (let i = -2; i <= 2; ++i) {
          const a = i * 3.34 + j
          glass.spray?.(x + .643 * i, 1.337, -12.498, 1.325,
            1.214 + 1.45 * Math.abs(cos(a * .736)), .209 * sin(a), i % 2 ? 2 : 1,
            .922 + .15 * cos(a), .065)
        }
        // Troughs along the outer sill leave the glazing clear above.
        box(x, .039, -11.097, 3.476, .463, .886, shadowStone)
        box(x, .277, -11.097, 3.521, .079, .935, limestone)
        box(x, .311, -11.097, 3.399, .039, .807, 0x352919, 2)
        for (let i = -4; i <= 4; i++) {
          const a = i * 4.407 + j
          glass.spray?.(x + .353 * i, .262, -11.016 + .232 * sin(a), .866,
            .675 + .183 * cos(a), .94 * sin(a), (i + j) % 4 ? 2 : 3, .886 + .198 * sin(a), .281)
        }
        for (let h of [2.6, 6.18]) {
          for (let k = -3; k <= 3; k++) {
            const xx = x + k * 0.58
            rod(xx, h, -12.941, 0.555, 3.17, .171, (j + k) % 3 === 0 ? 0x34474a : 0x4a5c5d)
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
          ], 7, 6)
        const spring = 8.218
        arch(x, spring, -11.77, 2.12, .12, .2, iron, 20)
        arch(x, spring, -11.75, 1.875, .057, .144, frame, 20)
        // End frames pick up the purlins at both ends of each wing.
        arch(x, spring, -20.274, 2.098, .12, .172, iron, 16)
        rod(x, spring, -20.274, 4.241, .177, .239)
        rod(x, 8.028, -11.905, 4.236, .421, .197, zinc)
        for (let i = 0; i < 16; i++) {
          let a = (pi * i) / 16,
            b = (pi * (i + 1)) / 16
          let xx = x + 2.1 * cos(a),
            yy = spring + 2.1 * sin(a)
          const xn = x + 2.1 * cos(b),
            yn = spring + 2.1 * sin(b)
          rod(x + cos(a), spring + sin(a), -11.78, 2.06, 0.048, 0.065, iron, a)
          rod(xx, yy, -16.084, .066, .064, 8.584)
          glass.panel([
            [x, spring, -11.8],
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
        for (const e of sides) decal(tex.window, x + e, 6.1, -12.834, 1.91, 3.08, 0, 0xc5a38a, .8)
      }
      const x = 5.85 * d,
        z = -0.6
      basin(x, z)
      for (const pos of [-6, 5.15]) {
        parterre(x, pos)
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
          if (k % 2 === 0) ball(x + dx, .358, pos + dz, .294, green, 4, .527)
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
      promenadeEdge(d)
      box(d * 23.99, -.071, -12.417, 24.38, .251, 1.164, shadowStone)
    }
    terrace()
    lowerGarden()
    grove()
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

// The open spread is bars 9–16 of the actual recital. Three staves per
// system, treble over two bass clefs (second manual and pedal), 6/8.
function firstLight(T) {
  const sheet = document.createElement('canvas')
  const spread = 1024
  sheet.width = spread + 96
  sheet.height = 672
  const c = sheet.getContext('2d')
  const paper = c.createLinearGradient(0, 0, spread, 0)
  for (const [at, value] of [
    [0, '#bf9567'], [.01, '#e5c797'], [.12, '#fbe5b8'], [.45, '#edd1a1'],
    [.495, '#c9a776'], [.5, '#744c2e'], [.51, '#cfa86f'], [.59, '#f3dca5'],
    [.89, '#f9e5b4'], [.99, '#efd1a5'], [1, '#bc986b'],
  ]) paper.addColorStop(at, value)
  c.fillStyle = paper
  c.fillRect(0, 0, spread, sheet.height)
  c.fillStyle = c.strokeStyle = '#301c13'
  c.textAlign = 'center'
  const text = (s, x, y, font = 'italic 17px Georgia, serif') => {
    c.font = font
    c.fillText(s, x, y)
  }
  const stroke = (x, y, X, Y, w = 1.6) => {
    c.beginPath()
    c.lineWidth = w
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
  }
  const ellipse = (x, y, rx, ry, hollow = false) => {
    c.beginPath()
    c.ellipse(x, y, rx, ry, -.32, 0, 2 * pi)
    if (hollow) {
      c.lineWidth = 2.77
      c.stroke()
    } else c.fill()
  }
  const accident = (x, y, sharp = false) => {
    if (sharp) {
      for (const d of [-1, 1]) {
        stroke(x + d * 2, y - 10, x + d * 2, y + 10, 1.2)
        stroke(x - 5, y + d * 3 + 1, x + 5, y + d * 3 - 1, 2.4)
      }
    } else {
      stroke(x, y - 15, x, y + 4, 1.4)
      c.beginPath()
      c.moveTo(x, y + 4)
      c.bezierCurveTo(x + 14, y - 5, x + 4, y - 8, x, y - 2)
      c.stroke()
    }
  }
  const clef = (x, y, high) => {
    c.save()
    c.translate(x, y)
    c.lineWidth = high ? 2.8 : 3.4
    c.beginPath()
    if (high) {
      c.moveTo(3, 28)
      c.bezierCurveTo(15, 21, 2, 7, -5, 19)
      c.bezierCurveTo(-16, 36, 13, 47, 12, 23)
      c.bezierCurveTo(11, 8, -10, 14, -9, -4)
      c.bezierCurveTo(-8, -18, 4, -22, 2, -9)
      c.bezierCurveTo(0, 0, -14, 11, -10, 25)
      c.moveTo(-3, -8)
      c.lineTo(6, 42)
      c.bezierCurveTo(8, 52, -6, 55, -5, 46)
    } else {
      c.moveTo(-8, 9)
      c.bezierCurveTo(-9, -10, 28, 1, -7, 29)
    }
    c.stroke()
    if (high) ellipse(-4, 46, 3.3, 3)
    else {
      ellipse(-7, 9, 4.4, 4)
      ellipse(12, 4, 2, 2)
      ellipse(12, 12, 2, 2)
    }
    c.restore()
  }
  // Diatonic heights, D minor. B flat is in the key signature.
  const step = m => Math.floor(m / 12) * 7 + [0,0,1,2,2,3,3,4,5,5,6,6][m % 12]
  function notes(x, y, staff, tones, duration, down = false) {
    let base, tip
    for (const m of tones) {
      const h = step(m) - (staff ? 25 : 37)
      const H = y + 32 - 4 * h
      for (let j = -2; j >= h; j -= 2) stroke(x - 9, y + 32 - j * 4, x + 9, y + 32 - j * 4)
      for (let j = 10; j <= h; j += 2) stroke(x - 9, y + 32 - j * 4, x + 9, y + 32 - j * 4)
      if ([1, 3, 6, 8].includes(m % 12)) accident(x - 14, H, m % 12 === 1 || m % 12 === 6)
      ellipse(x, H, duration === 6 ? 4.85 : 6, duration === 6 ? 2.65 : 4, duration === 6)
      if (!(duration % 3)) ellipse(x + 11, H - (h % 2 ? 0 : 4), 1.66, 1.66)
      base = down ? Math.min(base ?? H, H) : Math.max(base ?? H, H)
      tip = down ? Math.max(tip ?? H, H) : Math.min(tip ?? H, H)
    }
    const d = down ? -1 : 1
    const X = x + d * 5
    const Y = tip - d * 27
    stroke(X, base, X, Y, 1.9)
    return [X, Y, d]
  }
  function phrase(x, y, number) {
    const [, , pedal, left, tune] = score[number]
    const at = pulse => x + 15 + pulse * 30
    notes(at(0), y + 160, 2, [pedal], 6)
    for (let t = 0; t < left.length; t += 2)
      notes(at(t * 6 / left.length), y + 80, 1, left.slice(t, t + 2), 12 / left.length, true)
    let beam = []
    for (let t = 0; t < tune.length;) {
      let end = t + 1
      while (end < tune.length && !tune[end]) end++
      if (tune[t] <= 0) {
        t = end
        continue
      }
      const stem = notes(at(t), y, 0, [tune[t]], end - t, true)
      if (end - t === 1) {
        beam.push(stem)
        if (end % 3 === 0 || !tune[end] || (end < 5 && !tune[end + 1])) {
          const [a, b, d] = beam[0]
          const [u, v] = stem
          if (beam.length === 1) {
            c.lineWidth = 3
            c.beginPath()
            c.moveTo(a, b)
            c.bezierCurveTo(a + 5, b + 5*d, a + 15, b + 10*d, a + 8, b + 18*d)
            c.stroke()
          } else {
            stroke(a, b, u, v, 4.5)
            if (beam.length === 3) stroke(...beam[1].slice(0, 2), (a + u) / 2, (b + v) / 2)
          }
          beam = []
        }
      }
      t = end
    }
  }
  for (let page = 0; page < 2; page++) {
    const m = 512 * page
    text('First Light', m + 256, 49, 'italic 35px Georgia, serif')
    text('Op. 2', m + 449, 48)
    text(page ? 'Grand jeu' : 'Cantabile', m + 74, 87)
    stroke(m + 33, 60, m + 482, 60, 1.1)
    for (let row = 0; row < 2; row++) {
      const number = 8 + 4 * page + 2 * row
      const y = 124 + row * 264
      text(String(number + 1), m + 19, y - 9)
      for (let stave = 0; stave < 3; ++stave) {
        const h = y + stave * 80
        for (let j = 0; j < 5; ++j) stroke(m + 30, h + j * 8, m + 481, h + j * 8, 1.21)
        clef(m + 49, h, !stave)
        accident(m + 70, h + (stave ? 24 : 16))
        if (!page && !row) {
          text('6', m + 89, h + 15, 'bold 22px Georgia, serif')
          text('8', m + 89, h + 31, 'bold 22px Georgia, serif')
        }
      }
      for (const a of [30, 291, 481]) stroke(m + a, y, m + a, y + 192, a === 30 ? 3.67 : 1.55)
      phrase(m + 103, y, number)
      phrase(m + 298, y, number + 1)
    }
    text('—   ' + (3 + page) + '   —', m + 256, 640)
  }
  // Put the drawknob inscriptions in a transparent strip beside the
  // spread. Leave a gutter around the ink for bilinear filtering.
  const image = new T.CanvasTexture(sheet)
  image.userData.music = [0, 0, spread / sheet.width, 1]
  image.userData.faces = Object.values(drawknobs).map(({ division, rank, feet }, i) => {
    const x = spread + 48, y = 42 + i * 84
    c.fillStyle = c.strokeStyle = '#211b1a'
    c.beginPath()
    c.ellipse(x, y, 34, 34, 0, 0, 2 * pi)
    c.lineWidth = 2.2
    c.stroke()
    text(division, x, y - 12, 'bold 15px Georgia, serif')
    c.font = 'bold 17px Georgia, serif'
    c.fillText(rank[0].toUpperCase() + rank.slice(1), x, y + 6, 59)
    text(feet + '′', x, y + 25, 'bold 19px Georgia, serif')
    return [(x - 39) / sheet.width, (y - 39) / sheet.height, 78 / sheet.width, 78 / sheet.height]
  })
  image.colorSpace = T.SRGBColorSpace
  return image
}

// Glass stays out of the opaque ambient-occlusion geometry. The surrounding
// sky and its reflection in each pane use the same environment and azimuth.
const environment = `
uniform sampler2D sky;
vec3 atmosphere(vec3 d){
  d=normalize(d);
  // The bright cloud opening is at UV (.618, .598), about 18 degrees up.
  // Centre it on the baked sun at 40 degrees. Shift rays along
  // its azimuth, keeping the horizon level. Let the displacement
  // fall away behind the sun to retain the scale of the far clouds.
  const vec3 light=normalize(vec3(-.53,.83,-.84));
  const vec3 axis=normalize(vec3(light.x,0.,light.z));
  const float c=dot(light,axis);
  const float shift=(cos(.308)-c)/(1.-cos(.308)*c);
  const float scale=inversesqrt(1.-shift*shift);
  vec3 aligned=normalize(d+axis*((scale-1.)*dot(d,axis)+scale*shift));
  float sun=max(dot(d,light),0.);
  vec3 skyRay=normalize(mix(d,aligned,sun*sun));
  float a=atan(skyRay.x,-skyRay.z)/6.283185;
  float v=clamp(.5+asin(clamp(skyRay.y,-1.,1.))/3.141593,.003,.997);
  // Longitude repeats. Differentiate across the short way round the seam,
  // avoiding a single dotted column of over-blurred clouds when turning.
  vec2 uv=vec2(.708+a,v), dx=dFdx(uv), dy=dFdy(uv);
  dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
  vec3 photo=textureGrad(sky,uv,dx,dy).rgb;
  float horizon=smoothstep(-.09,.32,d.y);
  vec3 tint=pow(max(photo,vec3(.002)),vec3(2.24))*vec3(1.08,1.025,1.027);
  tint=mix(vec3(.863,.682,.463),tint,.36+.64*horizon);
  tint+=vec3(1.,.744,.456)*(.32*pow(sun,12.)+2.23*pow(sun,510.));
  // Compress the shoulder of the sky independently of the building.
  // This keeps lit cloud detail and its colour in the glazing.
  vec3 excess=max(tint-.705,vec3(0.));
  tint=min(vec3(.705),tint)+.237*excess/(.275+excess);
  return mix(vec3(.38,.316,.237),tint,smoothstep(-.14,.035,d.y));
}
`
export function envelope(T, root, texture, leaves, sunlight = null) {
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
    indices = [],
    paneUV = []
  const sprays = [],
    uv = [],
    light = [],
    faces = [],
    infill = []
  return {
    // The set-back diamond lights are already batched by colour.
    // Preserve the lead and coloured transmission. Only the glass
    // returns the sky above each bay as the viewer walks past.
    leaded(surface) {
      return {
        uniforms: {
          sky: { value: texture }, surface: { value: surface },
          outside: { value: leaves ? 1 : 0 },
        },
        transparent: true,
        vertexShader: `
          attribute vec4 tint;
          varying vec4 col;
          varying vec2 v;
          varying vec3 p;
          void main(){
            vec4 q=modelMatrix*vec4(position,1.);
            p=q.xyz;
            col=tint;v=uv;
            gl_Position=projectionMatrix*viewMatrix*q;
          }`,
        fragmentShader: environment + `
          uniform sampler2D surface;
          uniform float outside;
          varying vec4 col;
          varying vec2 v;
          varying vec3 p;
          void main(){
            vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
            vec2 uv=v;
            if(p.y<3.7){
              // Register the two heavy lead lines in the glass with
              // the actual bars 370 mm either side of each centre.
              bool inner=abs(normal.z)>.5&&p.z<59.;
              vec2 rails=inner?vec2(.377,.703):vec2(.335,.658);
              float span=inner?.216:.214;
              float x=abs(v.x-.5);
              float u=(1./6.)*min(1.,x/span)+(1./3.)*max(0.,(x-span)/(.5-span));
              uv.x=.5+sign(v.x-.5)*u;
              uv.y=.309*min(1.,v.y/rails.x)
                   +.405*clamp((v.y-rails.x)/(rails.y-rails.x),0.,1.)
                   +.286*max(0.,(v.y-rails.y)/(1.-rails.y));
            }
            vec4 pane=texture2D(surface,uv)*col;
            vec3 incident=normalize(p-cameraPosition);
            vec3 ray=reflect(incident,normal);
            // The rolled glass varies in thickness between diamond lights.
            vec2 phase=uv*vec2(25.133,58.14);
            ray.xy+=.012*sin(phase+dot(p,vec3(.108,.051,.134)))*
                    (1.-smoothstep(vec2(.52),vec2(2.),fwidth(phase)));
            vec3 skyColor=atmosphere(ray);
            if(pane.a<.002)discard;
            float polished=smoothstep(.012,.107,max(pane.r,pane.b));
            float horizon=mix(.20,-.015,outside);
            float skyWeight=smoothstep(horizon-.15,horizon+.19,ray.y);
            vec3 reflected=mix(vec3(.068,.062,.057),skyColor,skyWeight);
            float R=.042+.958*pow(1.-clamp(abs(dot(incident,normal)),0.,1.),5.);
            vec3 transmitted=pane.rgb*vec3(.495,.62,.75);
            pane.rgb=mix(transmitted,reflected,polished*(2.*R/(1.+R)));
            gl_FragColor=pane;
            #include <colorspace_fragment>
          }`,
      }
    },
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
    panel(corners, across = 1, up = 1) {
      const [a, b, c, d] = corners
      if (d && (across !== 1 || up !== 1)) {
        const at = (i, j) => {
          const u = i / across, v = j / up
          return a.map((x, k) => (x + u * (b[k] - x)) * (1 - v) +
            (d[k] + u * (c[k] - d[k])) * v)
        }
        for (let i = 0; i < across; i++)
          for (let j = 0; j < up; j++)
            this.panel([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)])
        return
      }
      // Slight manufacturing variation stays attached to each pane,
      // including in the mirrored water views. No screen-space noise.
      const k = points.length / 3
      const sig = sin(b[0] * 9.27 + c[1] * 13.27 + b[2] * 1.17 + k * .891)
      points.push(...a, ...b, ...c)
      paneUV.push(0, 0, sig, 1, 0, sig, 1, 1, sig)
      indices.push(k, k + 1, k + 2)
      if (d) {
        points.push(...d)
        paneUV.push(0, 1, sig)
        indices.push(k, k + 2, k + 3)
      }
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
            uniforms: { garden: { value: leaves }, sunlight: { value: sunlight } },
            defines: sunlight ? { PROJECT_SUN: 1 } : {},
            vertexShader: `attribute float luma;varying vec2 st;varying float power,shade;varying vec3 p;
            uniform sampler2D sunlight;
            void main(){
              st=uv;power=luma;p=(modelMatrix*vec4(position,1.)).xyz;
              shade=0.;
              #ifdef PROJECT_SUN
              // Match the stone and the water. The 16-bit atlas gives the
              // first opaque height along this sloping ray. A missing
              // texture samples black and leaves the crown unshadowed.
              vec2 q=(p.xz+p.y*vec2(53.,84.)/83.-vec2(-18.,34.))/vec2(48.,64.);
              if(max(abs(q.x-.5),abs(q.y-.5))<=.5){
                float h=dot(texture2D(sunlight,vec2(q.x,1.-q.y)).rg,vec2(31.875,.12451172));
                shade=smoothstep(.032,.095,h-p.y);
              }
              #endif
              gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
            fragmentShader: `uniform sampler2D garden;varying float power,shade;varying vec3 p;varying vec2 st;
            void main(){
              vec4 sample0=texture2D(garden,st,-.4);
              if(sample0.a<.36)discard;
              float d=length(cameraPosition-p);
              vec3 radial=normalize(p-cameraPosition);
              float trans=pow(max(0.,dot(radial,normalize(vec3(-.53,.83,-.84)))),8.);
              vec3 c=pow(sample0.rgb,vec3(2.15))*vec3(.96,.934,.74)*power;
              c*=1.-vec3(.49,.37,.27)*shade;
              c+=trans*vec3(.153,.12,.044)*(1.-shade);
              c=mix(c,vec3(.13,.166,.196)+trans*vec3(.25,.198,.137),1.-exp(-d*.0038));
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
      g.setAttribute('lightUV', new T.Float32BufferAttribute(paneUV, 3))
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
        attribute vec3 lightUV;
        varying vec3 p,n,sheet;
        void main(){vec4 a=modelMatrix*vec4(position,1.);
          n=normal;p=a.xyz;sheet=lightUV;
          gl_Position=projectionMatrix*viewMatrix*a;}`,
          fragmentShader:
            environment +
            `
          varying vec3 p,n,sheet;
          void main(){
            vec3 v=normalize(p-cameraPosition);
            vec3 N=normalize(n);
            // Add the internal returns of both faces of a thin sheet.
            float side=.041+.959*pow(max(0.,1.-abs(dot(v,N))),5.);
            float reflected=2.*side/(1.+side);
            vec3 ray=reflect(v,N);
            vec2 edge=min(sheet.xy,1.-sheet.xy);
            float distanceToLead=min(edge.x,edge.y);
            float halfPixel=min(.12,.5*fwidth(distanceToLead));
            float border=1.-smoothstep(.009-halfPixel,.074+halfPixel,distanceToLead);
            float grain=sheet.z;
            // Bow and small variations stay attached to the rolled sheets.
            // A ray returned toward the floor sees a much darker interior.
            float wave=.007*sin(p.y*6.2+p.z*2.36+p.x*.95);
            ray.xy+=(sheet.xy-.5)*(.02+.009*grain)+vec2(.014*grain,wave-.011*grain);
            vec3 cloud=atmosphere(ray)*mix(.27,1.,smoothstep(-.33,.15,ray.y));
            // At the upright fanlights the painted rods divide the panes.
            // Keep their edges against the sky even when a spoke or a
            // glazing bar falls between adjacent pixel centres.
            vec2 distance=edge/max(fwidth(sheet.xy),vec2(.0001));
            float bar=1.-smoothstep(.08,1.18,min(distance.x,distance.y));
            float leak=step(.97,abs(N.z))*bar*.36;
            float stain=.067+.038*grain+.164*border+leak;
            float opacity=reflected+(1.-reflected)*stain;
            vec3 color=mix(vec3(.042,.132,.149),cloud,reflected/opacity);
            gl_FragColor=vec4(color,opacity);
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
  // A rising core stays connected to the centre nozzle. Follow the
  // ascending part of the same parabola as the surrounding spray. Water
  // slows and broadens up the column, then breaks into individual drops.
  for (const d of [-1, 1]) {
    const base = verts.length / 3, cuts = 7, steps = 16
    const rise = 4 * 1.78, drop = rise + 2.25 - 2.1
    for (let j = 0; j <= steps; ++j) {
      const f = j / steps, t = .453 * f
      const y = 2.25 + rise * t - drop * t * t
      const width = .034 * Math.sqrt(rise / Math.max(1, rise - 2 * t * drop))
      for (let k = 0; k < cuts; k++) {
        const a = k * 2 * pi / cuts, r = width * (1 + .11 * sin(j + 3 * k))
        verts.push(5.85 * d + r * cos(a), y, 71.4 + r * sin(a))
        normals.push(cos(a), 0, sin(a))
        rivulets.push(-1, f)
        if (j === steps) continue
        const u = base + j * cuts + k, v = base + j * cuts + (k + 1) % cuts
        elements.push(u, u + cuts, v, v, u + cuts, v + cuts)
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
      uniform float time;
      varying vec2 v; varying vec3 n,p;
      void main(){
        v=rivulet; n=normal; p=position;
        if(v.x<0.)p.xz+=v.y*v.y*vec2(.024*sin(14.*v.y-16.*time),.021*cos(19.*v.y-21.*time));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:environment+`
      varying vec2 v; varying vec3 n,p;
      uniform float time;
      void main(){
        vec3 view=normalize(p-cameraPosition);
        vec3 normal=normalize(n+vec3(.051*sin(23.*v.y-28.*time),0.,.065*cos(19.*v.y-time*21.)));
        vec3 incident=reflect(view,normal);
        float reflectivity=pow(max(0.,1.-abs(dot(normal,view))),3.);
        float glint=pow(max(dot(incident,normalize(vec3(-.53,.83,-.84))),0.),28.);
        vec3 reflection=atmosphere(incident);
        float stream=.5+.5*cos(24.*(v.y-time*1.19)+v.x);
        vec3 c=mix(vec3(.45,.63,.68),reflection,.7)+vec3(.88,.85,.78)*glint;
        float alpha=(.383+.31*reflectivity+.18*stream)*(1.-v.y*.25);
        if(v.x<0.){
          alpha*=1.-smoothstep(.53,1.,v.y);
          c=mix(c,vec3(.782,.883,.92),.291+.46*v.y);
        }
        gl_FragColor=vec4(c,alpha);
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
        flight.push(stem ? a + i * 2.39996 : a, i / 84 + j * .034, stem ? 1 : 0)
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
      p.xz+=vec2(cos(a),sin(a))*t*mix(1.09,.347,k)+t*t*vec2(.071,.038)*variation;
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      // Differentiate the ballistic trajectory in view space so fast drops
      // leave fine streaks and the spray rounds off at the top of its arc.
      vec2 speed=vec2(cos(a),sin(a))*mix(1.09,.347,k)+2.*t*vec2(.071,.038)*variation;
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
