import { guestStyles } from './wardrobe.js'

// Live costume and motion workshop. Figures face +Z, units are metres.
// Joint zero is the pelvis. One vertex stream per cut and detail level,
// shared between people. Pigment and articulation travel as four bytes.
const { sin, cos, PI, atan2, hypot, acos, abs, min, max } = Math
const TAU = 2 * PI
const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
const ease = (x) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t
const wave = (a) => atan2(sin(a), cos(a))
const sides = [-1, 1]

// Name order matches the resident registry. Cut, coat, contrast, metal,
// stone, stature, breadth. Guests can share a cut without sharing dyes.
const designs = [
  [0, 0x483254, 0x221b38, 0xd8a452, 0x2da49e, 0.978, 0.976], // Mara, dealer
  [1, 0x163d47, 0x172435, 0xd7b475, 0x47ba93, 1.034, 1.044],
  [2, 0x8b2936, 0x441e35, 0xcf8542, 0x58afbb, 1.011, 1.083],
  [3, 0x354764, 0x252234, 0xeab776, 0x9fcfd9, 0.96, 0.946],
  [1, 0x68422d, 0x3e2332, 0xc58c49, 0x64d5af, 0.988, 0.96],
  [2, 0x263445, 0x172033, 0xa5b2b8, 0x6cbae6, 1.004, 1.025],
  [0, 0x14605a, 0x173438, 0xe6b871, 0xbf423b, 0.937, 0.946],
  [3, 0x623248, 0x302238, 0xc68f4b, 0x4db9af, 1.018, 1.02],
  [2, 0x295348, 0x1f292e, 0xca924c, 0xd94551, 0.969, 1.004],
  [3, 0x80502f, 0x392438, 0xe5b26b, 0x24a894, 0.973, 0.958],
  [1, 0x203f63, 0x171d2b, 0xd4b275, 0x689eb8, 1.035, 1.003],
  [0, 0x852626, 0x3f1c30, 0xd89646, 0x6be5bf, 0.989, 1.006],
]
// Four patterns, each with two finishes. Dye and metal match the
// first-person sleeve. Lining, stone, feather and lace complete the set.
const finishes = [
  [0, 0x311f47, 0xba8ad9, 0x854ca4, 0xf4dec6],
  [1, 0x112f36, 0x36dfbd, 0x137873, 0xeadaaa],
  [2, 0x421829, 0x48bcaa, 0xcc2d40, 0xf1ce8f],
  [3, 0x13233f, 0x4eadd2, 0x1b4e93, 0xcbd8e3],
  [1, 0x422221, 0xf0ab5d, 0xb44d22, 0xffe1b5],
  [3, 0x112b28, 0x79cd94, 0x106043, 0xe0d0a3],
  [2, 0x283846, 0x64cbe0, 0xe7deca, 0xf4e7d0],
  [0, 0x421734, 0xc44367, 0xca627b, 0xf3dbd8],
]
const outfits = guestStyles.map(({ id, dye, accent }) => {
  const [cut, contrast, stone, feather, lace] = finishes[id]
  return [cut, dye, contrast, accent, stone, 1, 0.997, feather, lace]
})
// Feather extension, hem raise and mask flare. These leave the eye line,
// skin weights and cached contact shading intact.
const tailoring = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, -0.106, 0.151],
  [0, -0.079, -0.12],
  [-0.033, 0.141, 0.07],
  [0.045, 0.111, -0.071],
]
// Visiting members wear muted coats. Save the bright court colours and
// hand-held implements for named residents with a conversation.
const visitorDyes = [
  [0x4b383b, 0x2a202d, 0xb89568, 0x458174],
  [0x274458, 0x232436, 0xc4934d, 0x7397ad],
  [0x345347, 0x243836, 0xc49a5a, 0xb54f49],
  [0x454069, 0x282339, 0xc5a27d, 0x648585],
  [0x754532, 0x381c2d, 0xc39855, 0x70a38a],
]
const [
  cloth,
  lining,
  trim,
  metal,
  gem,
  leather,
  glove,
  black,
  ivory,
  print,
  lace,
  brocade,
  satin,
  rim,
  plumage,
  ink,
] = Array.from({ length: 16 }, (_, i) => i)
const [jade, cobalt, sponge, ganache, foliage, honey, spring, lemon] = Array.from(
  { length: 8 },
  (_, i) => 16 + i,
)
function pigments(T, design, guest) {
  const [, base, contrast, foil, stone] = design
  const palette = new Float32Array(24 * 4)
  function paint(id, color, type = 0, power = 1) {
    const c = new T.Color(color)
    palette.set([c.r * power, c.g * power, c.b * power, type], 4 * id)
  }
  paint(cloth, base)
  paint(lining, contrast)
  paint(trim, foil, 2, 0.72)
  paint(metal, foil, 2)
  paint(gem, stone, 3)
  paint(leather, 0x2c201e, 1)
  paint(glove, 0x422e29, 1)
  paint(black, 0x08070d, 0, 0.46)
  paint(ivory, 0xf1dfb8, 4)
  paint(print, 0xc64a3d, 4)
  paint(lace, design[8] ?? 0xe4cfb1)
  paint(brocade, base, 5, 1.3)
  paint(satin, contrast, 5, 1.56)
  paint(rim, 0xfad896, 2)
  paint(plumage, design[7] ?? (guest ? contrast : base), 1, 1.17)
  paint(ink, 0x1a1c2c, 4)
  paint(jade, 0x15514c, 4)
  paint(cobalt, 0x246074, 4)
  paint(sponge, 0xca8949, 1)
  paint(ganache, 0x572514, 4)
  paint(foliage, 0x3e772b, 4)
  paint(honey, 0xab460e, 4)
  paint(spring, 0x528494, 3)
  paint(lemon, 0xfbc646, 1)
  return palette
}

function tailor(T, kit, cut, near, visitor, gallery) {
  const distant = gallery ? [] : null
  const p = [],
    bindings = [],
    triangles = []
  const hip = 0,
    chest = 1,
    head = 2,
    prop = 15
  const vec = T.Vector3
  const ringN = near ? 26 : 12
  // A two-weight bind is sufficient at elbows, waist and collar.
  function point(pos, pigment, bind) {
    let [x, y, z] = pos
    if (typeof bind === 'function') bind = bind(x, y, z)
    // Fit the sleeve to the wrist once while cutting it. This keeps
    // the two brass rims on the forearm and bakes their actual shape.
    if (
      typeof bind !== 'number' &&
      (bind[0] === 11 || bind[0] === 12) &&
      bind[1] === bind[0] + 2 &&
      pigment !== glove
    ) {
      const centre = 0.251 * Math.sign(x)
      const width = 0.59 + 0.41 * clamp((y - 0.776) / 0.093)
      x = centre + width * (x - centre)
      z = 0.089 + width * (z - 0.089)
      bind = bind[0]
    }
    p.push(x, y, z)
    if (typeof bind === 'number') bindings.push(bind, bind, 0, pigment)
    else bindings.push(bind[0], bind[1], Math.round(255 * clamp(bind[2])), pigment)
    return bindings.length / 4 - 1
  }
  function grid(cols, rows, sample, pigment, bind, closed = false, invert = false, poles = false) {
    const start = bindings.length / 4,
      pitch = closed ? cols : cols + 1
    // A bead needs a single vertex at each pole. Sharing it leaves
    // room in the close mesh for the finger webs and lens recesses.
    for (let j = 0; j <= rows; j++) {
      const width = poles && (j === 0 || j === rows) ? 1 : pitch
      for (let i = 0; i < width; i++) point(sample(i / cols, j / rows, j), pigment, bind)
    }
    function tessellate(indices, across, down) {
      for (let j = 0; j < down; j++) {
        const row = Math.round((j * rows) / down)
        const base = start + row * pitch - (poles && row ? pitch - 1 : 0)
        const step =
          (Math.round(((j + 1) * rows) / down) - row) * pitch - (poles && !row ? pitch - 1 : 0)
        for (let i = 0; i < across; i++) {
          const a = base + Math.round((i * cols) / across)
          const b = base + (Math.round(((i + 1) * cols) / across) % pitch)
          if (poles && !j) indices.push(base, b + step, a + step)
          else if (poles && j + 1 === down) indices.push(a, b, base + step)
          else if (invert) indices.push(a, a + step, b, b, a + step, b + step)
          else indices.push(a, b, a + step, b, b + step, a + step)
        }
      }
    }
    tessellate(triangles, cols, rows)
    // Resample each panel separately so a coarse face never crosses a
    // seam. Keep the same end rings, mask openings and joint weights.
    if (distant)
      tessellate(
        distant,
        closed ? max(4, Math.round(cols * 0.55)) : Math.ceil(cols / 2),
        Math.ceil(rows / 2),
      )
  }
  function shell(rows, pigment, bind, cols = ringN, fold = 0) {
    grid(
      cols,
      rows.length - 1,
      (t, v, j) => {
        const [y, rx, rz, x = 0, z = 0] = rows[j],
          a = t * TAU
        const f = 1 + fold * (0.61 * cos(9 * a + 5 * v) + 0.39 * cos(7 * a - 9 * v))
        return [x + rx * sin(a) * f, y, z + rz * cos(a) * f]
      },
      pigment,
      bind,
      true,
    )
  }
  function bead(x, y, z, r, pigment, bind, sy = 1, sz = 1, cols = near ? 10 : 6) {
    // The 7 mm rivets use fewer faces than the polished stones.
    const stud = r < 0.0105
    if (stud) cols = min(6, cols)
    const rows = near && !stud ? 6 : 3
    grid(
      cols,
      rows,
      (t, v) => {
        const a = t * TAU,
          h = (v - 0.5) * PI,
          d = r * cos(h)
        return [x + d * sin(a), y + r * sy * sin(h), z + sz * d * cos(a)]
      },
      pigment,
      bind,
      true,
      false,
      true,
    )
  }
  function ribbon(path, segments, width, axis, pigment, bind, flip = false) {
    grid(
      segments,
      1,
      (u, v) => {
        const a = path(u)
        a[axis] += width * (v - 0.5)
        return a
      },
      pigment,
      bind,
      false,
      flip,
    )
  }
  function braid(path, steps, r, pigment, bind) {
    // A small tube parallel transported along a piping seam.
    const pts = Array.from({ length: steps + 1 }, (_, i) => new vec(...path(i / steps)))
    let normal = new vec(0, 0, 1)
    const col = near ? 5 : 3
    for (const [i, c] of pts.entries()) {
      const tangent = pts[min(steps, i + 1)]
        .clone()
        .sub(pts[max(0, i - 1)])
        .normalize()
      if (abs(normal.dot(tangent)) > 0.96) normal.set(1, 0, 0)
      if (abs(normal.dot(tangent)) > 0.96) normal.set(0, 1, 0)
      const bitangent = new vec().crossVectors(tangent, normal).normalize()
      normal = new vec().crossVectors(bitangent, tangent).normalize()
      for (let j = 0; j < col; j++) {
        const b = c
          .clone()
          .addScaledVector(normal, cos((TAU * j) / col) * r)
          .addScaledVector(bitangent, sin((TAU * j) / col) * r)
        const n = point([b.x, b.y, b.z], pigment, bind)
        if (i) {
          const m = j === 0 ? n + col - 1 : n - 1
          triangles.push(m - col, n - col, m, m, n - col, n)
        }
      }
    }
  }
  function part(g, pigment, bind, reshape) {
    const first = bindings.length / 4,
      a = g.attributes.position
    for (let j = 0; j < a.count; j++) {
      const x = a.getX(j),
        y = a.getY(j),
        z = a.getZ(j)
      point(reshape(x, y, z), pigment, bind)
    }
    for (let j = 0; j < g.index.count; j += 3) {
      const t = g.index.getX(j)
      triangles.push(first + t, first + g.index.getX(j + 1), first + g.index.getX(j + 2))
    }
  }

  // The metacarpals form a single glove, ending in four shared webs.
  // All dimensions are metres. Side reverses only the winding, never
  // which digit faces the approaching thumb.
  function dressGlove(i) {
    const s = sides[i],
      hand = 13 + i,
      cuff = 11 + i
    const grasp = !visitor && i === 1 - (cut % 2)
    const wrist = (x, y) => [cuff, hand, ease((0.795 - y) / 0.044)]
    if (!near) {
      // The same width, leading thumb and taper survive the gallery mesh.
      shell(
        [
          [grasp ? 0.661 : 0.636, 0.008, 0.027, s * (grasp ? 0.2 : 0.217), 0.1],
          [0.683, 0.018, 0.039, s * 0.235, 0.1],
          [0.715, 0.024, 0.042, s * 0.245, 0.098],
          [0.751, 0.026, 0.041, s * 0.248, 0.095],
          [0.807, 0.026, 0.031, s * 0.252, 0.091],
        ],
        glove,
        wrist,
        7,
      )
      bead(s * 0.218, 0.733, 0.131, 0.018, glove, wrist, 1.94, 0.87, 5)
      return
    }
    // A linen return closes the open sleeve behind the wrist. It is
    // fixed to the forearm, so the brass stays put when the palm turns.
    shell(
      [
        [0.778, 0.028, 0.031, 0.251 * s, 0.09],
        [0.768, 0.034, 0.036, 0.251 * s, 0.09],
        [0.772, 0.037, 0.039, 0.251 * s, 0.09],
        [0.785, 0.038, 0.041, 0.251 * s, 0.09],
      ],
      lace,
      cuff,
      12,
    )
    const join = (a, b) => {
      if (!a) return
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length
        if (b.length === 1) {
          if (s > 0) triangles.push(a[j], b[0], a[k])
          else triangles.push(a[j], a[k], b[0])
        } else if (s > 0) triangles.push(a[j], b[j], a[k], a[k], b[j], b[k])
        else triangles.push(a[j], a[k], b[j], a[k], b[k], b[j])
      }
    }
    // Arc length varies by digit. The carrying hand curves around a
    // narrow spine. The other rests with the fingertips below the palm.
    const webs = [0.057, 0.076, 0.097, 0.118, 0.14]
    const bases = [0.716, 0.707, 0.703, 0.704, 0.708]
    const rings = [
      [0, 0, 1],
      [0.018, -0.001, 0.98],
      [0.034, 0.004, 0.94],
      [0.041, 0.006, 0.98],
      [0.055, 0.015, 0.89],
      [0.067, 0.024, 0.83],
      [0.074, 0.03, 0.57],
      [0.077, 0.033, 0],
    ]
    const pinch = [
      [0, 0],
      [0.018, -0.001],
      [0.035, 0.007],
      [0.04, 0.013],
      [0.045, 0.03],
      [0.041, 0.046],
      [0.035, 0.054],
      [0.032, 0.057],
    ]
    const roots = [],
      top = []
    for (let finger = 0; finger < 4; finger++) {
      const length = [0.82, 0.965, 1, 0.94][finger]
      const z = (webs[finger] + webs[finger + 1]) / 2
      const y = (bases[finger] + bases[finger + 1]) / 2
      const width = webs[finger + 1] - z
      const path = grasp ? pinch : rings
      let last
      for (let k = 0; k < rings.length; k++) {
        const [drop, turn] = path[k]
        const a = path[max(0, k - 1)],
          b = path[min(k + 1, path.length - 1)]
        const tilt = atan2(b[1] - a[1], b[0] - a[0])
        const t = k / (rings.length - 1)
        // With identical joint indices the weight is free to describe
        // the arc that opens the glove in a wave.
        const bind = [hand, hand, t]
        const loop = []
        const segments = k === rings.length - 1 ? 1 : 6
        for (let j = 0; j < segments; j++) {
          if (!k && finger && j === 3) {
            loop.push(roots[finger - 1][0])
            continue
          }
          const h = cos((j * PI) / 3),
            r = sin((j * PI) / 3)
          const pad = width * rings[k][2]
          const x = 0.244 - length * turn + r * (k ? 1.11 * pad * cos(tilt) : 0.017)
          const py = k
            ? y - length * drop - r * 1.11 * pad * sin(tilt)
            : mix(bases[finger], bases[finger + 1], 0.5 + h * 0.5) + 0.004 * r * r
          const pz = z + h * pad + (finger - 1.5) * 0.0023 * t
          loop.push(point([s * x, py, pz], glove, bind))
        }
        if (!k) {
          roots.push(loop)
          for (let j = 0; j < 3; j++) {
            top[(3 - finger) * 3 + j] = loop[j]
            top[(4 + finger) * 3 + j] = loop[3 + j]
          }
        }
        join(last, loop)
        last = loop
      }
    }
    let last
    for (const [y, x, z, w, d] of [
      [0.807, 0.252, 0.091, 0.026, 0.031],
      [0.778, 0.25, 0.092, 0.026, 0.033],
      [0.751, 0.248, 0.095, 0.024, 0.039],
      [0.733, 0.246, 0.098, 0.021, 0.042],
    ]) {
      const ring = top.map((_, j) => {
        const a = (TAU * j) / top.length
        return point([s * (x + w * sin(a)), y, z + d * cos(a)], glove, wrist)
      })
      join(last, ring)
      last = ring
    }
    join(last, top)
    const thumb = [
      [0.248, 0.761, 0.114, 0.02],
      [0.233, 0.753, 0.126, 0.019],
      [0.22, 0.746, 0.135, 0.016],
      [0.211, 0.738, 0.139, 0.014],
      [0.2, 0.73, 0.135, 0.012],
      [0.193, 0.726, 0.13, 0.009],
      [0.188, 0.724, 0.126, 0.0001],
    ]
    grid(
      7,
      thumb.length - 1,
      (u, v, j) => {
        const [x, y, z, r] = thumb[j]
        const a = thumb[max(j - 1, 0)],
          b = thumb[min(j + 1, thumb.length - 1)]
        const tilt = atan2(a[0] - b[0], a[1] - b[1])
        return [
          s * (x + r * sin(TAU * u) * cos(tilt)),
          y - r * sin(TAU * u) * sin(tilt),
          z + r * cos(TAU * u),
        ]
      },
      glove,
      wrist,
      true,
      s > 0,
    )
  }

  const upper = (x, y) =>
    y < 0.89
      ? [hip, x < 0 ? 3 : 4, 0.91 * ease((0.89 - y) / 0.21) * ease(abs(x) / 0.069)]
      : [hip, chest, ease((y - 0.89) / 0.18)]
  for (let i = 0; i < 2; i++) {
    const s = sides[i]
    const armBind = (x, y) =>
      y > 0.89 ? [9 + i, 11 + i, ease((1.154 - y) / 0.171)] : [11 + i, 13 + i, 0]
    const legBind = (x, y) =>
      y > 0.28 ? [3 + i, 5 + i, ease((0.537 - y) / 0.136)] : [5 + i, 7 + i, ease((0.19 - y) / 0.103)]
    const arm = kit['arm' + s],
      leg = kit['leg' + s]
    if (near && leg) {
      for (const { g, tint } of leg)
        part(g, tint === 0x1c1922 ? lining : tint === 0x251919 ? leather : trim, legBind, (x, y, z) => [
          x * 0.8,
          y,
          z * 0.852,
        ])
    } else {
      const x = 0.09 * s
      shell(
        [
          [0.06, 0.07, 0.11, x, 0.038],
          [0.139, 0.058, 0.075, x],
          [0.338, 0.069, 0.073, x],
          [0.446, 0.075, 0.078, x],
        ],
        leather,
        legBind,
        8,
      )
      shell(
        [
          [0.413, 0.065, 0.076, x],
          [0.47, 0.074, 0.079, x],
          [0.544, 0.07, 0.078, x],
          [0.735, 0.084, 0.106, x],
          [0.905, 0.084, 0.107, x],
        ],
        lining,
        legBind,
        8,
      )
      shell(
        [
          [0.413, 0.076, 0.081, x],
          [0.437, 0.076, 0.081, x],
        ],
        trim,
        legBind,
        8,
      )
      shell(
        [
          [0, 0.065, 0.134, x, 0.044],
          [0.046, 0.072, 0.141, x, 0.044],
          [0.093, 0.067, 0.121, x, 0.036],
          [0.141, 0.05, 0.06, x],
        ],
        leather,
        7 + i,
        9,
      )
    }
    if (near && arm) {
      for (const { g, tint } of arm) {
        if (tint === 0x2f2120) continue // the articulated glove replaces the workshop blockout
        part(g, tint === 0x123456 ? cloth : tint === 0x1c1922 ? satin : trim, armBind, (x, y, z) => {
          // The upper braid in the workshop mesh was centred on
          // the wrist. Seat it on the inclined forearm instead.
          const shift = tint === 0xd19549 && y > 0.855 ? 0.0235 : 0
          return [x * 0.807, y, z * 0.821 - shift]
        })
      }
    } else {
      shell(
        [
          [0.779, 0.055, 0.065, 0.251 * s, 0.092],
          [0.837, 0.062, 0.068, 0.252 * s, 0.088],
          [1.016, 0.072, 0.08, 0.26 * s, -0.009],
          [1.083, 0.07, 0.077, 0.25 * s, -0.021],
          [1.173, 0.077, 0.08, 0.247 * s, -0.014],
          [1.318, 0.087, 0.1, 0.22 * s],
          [1.396, 0.086, 0.084, 0.216 * s],
          [1.446, 0.02, 0.035, 0.187 * s],
        ],
        cloth,
        armBind,
        9,
      )
      shell(
        [
          [0.788, 0.06, 0.075, 0.251 * s, 0.089],
          [0.816, 0.062, 0.074, 0.251 * s, 0.084],
        ],
        metal,
        armBind,
        8,
      )
    }
    dressGlove(i)
    if (cut === 1 || cut === 2) {
      // Shoulder guards follow the arm instead of hovering over it.
      shell(
        [
          [1.322, 0.095, 0.112, 0.218 * s],
          [1.354, 0.104, 0.119, 0.218 * s],
          [1.423, 0.086, 0.091, 0.201 * s],
          [1.45, 0.01, 0.012, 0.188 * s],
        ],
        satin,
        9 + i,
        near ? 16 : 9,
      )
      shell(
        [
          [1.331, 0.103, 0.118, 0.218 * s],
          [1.352, 0.107, 0.122, 0.218 * s],
        ],
        trim,
        9 + i,
        near ? 16 : 9,
      )
      if (near)
        for (let j = 0; j < 4; j++)
          bead(s * (0.216 + 0.082 * sin(j * 0.42)), 1.372, 0.111 * cos(j * 0.42), 0.008, metal, 9 + i)
    }
  }

  // Shaped doublet and front closure. The brass braid, shirt and sash
  // all follow the collar so they tilt together during a greeting.
  shell(
    [
      [0.707, 0.233, 0.178, 0, 0.009],
      [0.814, 0.216, 0.161, 0, 0.006],
      [0.935, 0.185, 0.145],
      [1.018, 0.157, 0.116],
      [1.13, 0.166, 0.125],
      [1.27, 0.198, 0.146],
      [1.349, 0.221, 0.133],
      [1.389, 0.226, 0.112],
      [1.429, 0.19, 0.096],
      [1.468, 0.087, 0.086],
    ],
    brocade,
    upper,
    ringN,
    0.021,
  )
  shell(
    [
      [0.984, 0.165, 0.13],
      [1.017, 0.165, 0.127],
      [1.067, 0.171, 0.131],
    ],
    leather,
    upper,
  )
  shell(
    [
      [1.044, 0.171, 0.131],
      [1.06, 0.172, 0.132],
    ],
    trim,
    upper,
  )
  shell(
    [
      [1.41, 0.129, 0.118],
      [1.471, 0.106, 0.113],
      [1.535, 0.105, 0.101],
      [1.58, 0.075, 0.081],
    ],
    lining,
    chest,
  )
  if (cut === 0 || cut === 3) {
    shell(
      [
        [1.379, 0.089, 0.089, 0, 0.013],
        [1.41, 0.108, 0.108],
        [1.452, 0.112, 0.108],
        [1.463, 0.111, 0.112],
      ],
      lace,
      chest,
      near ? 36 : 14,
      0.032,
    )
  }
  // A tapered front insert and two turned-back lapels.
  const flap = (s, t, f) => {
    const a = (cut === 1 ? 0.021 : 0.012) + t * 0.087
    const x = (a + 0.054 * f) * s
    const z = 0.146 + sin(t * PI) * 0.037 - 0.015 * t * t - 0.029 * f * t
    return [x, 1.085 + 0.31 * t + 0.024 * f, z]
  }
  grid(
    6,
    8,
    (u, v) => [
      (u - 0.5) * (0.034 + 0.15 * v),
      1.099 + 0.312 * v,
      0.145 + 0.033 * sin(v * PI) - 0.017 * v * v - 0.021 * abs(2 * u - 1) * v,
    ],
    cut === 1 || cut === 2 ? satin : lace,
    chest,
  )
  for (const s of sides) {
    grid(2, 9, (u, v) => flap(s, v, u), satin, chest, false, s < 0)
    if (near) braid((t) => flap(s, t, 0.05), 11, 0.005, trim, chest)
    else ribbon((t) => flap(s, t, 0.05), 7, 0.01, 0, trim, chest)
  }
  for (let j = 0; j < (near ? 5 : 3); j++)
    bead(0, 0.941 - 0.042 * j, 0.15 + 0.0075 * j, 0.0085, metal, upper, 1, 0.63, 6)
  bead(0, 1.026, 0.132, 0.04, trim, hip, 0.905, 0.244)
  bead(0, 1.026, 0.141, 0.026, gem, hip, 0.902, 0.288)
  if (near) {
    for (const s of sides)
      braid(
        (t) => [s * (0.024 + 0.033 * t), 0.717 + 0.258 * t, 0.191 - 0.052 * t],
        8,
        0.004,
        trim,
        upper,
      )
    for (let j = 0; j < 4; j++) {
      const t = 0.1 + 0.16 * j
      bead(
        0,
        1.099 + 0.312 * t,
        0.149 + 0.033 * sin(t * PI) - 0.013 * t * t,
        0.008,
        metal,
        chest,
        1,
        0.74,
        8,
      )
    }
  }

  // A half cape, a marshal's split coat, a long velvet cloak and a
  // scholar's stole. Pleats fan out from the shoulders to the hem.
  const cloakBind = (x, y, z) =>
    y > 0.89 ? upper(x, y) : [hip, x < 0 ? 3 : 4, 0.457 * ease((0.82 - y) / 0.4) * ease(abs(x) / 0.203)]
  function drape(u, v) {
    const asym = cut === 0 ? 0.185 : cut === 1 ? -0.06 : 0
    const a = mix(1.11 + asym, TAU - 1.13 + asym, u)
    const side = sin(a),
      rear = cos(a)
    const length = [0.329, 0.518, 0.197, 0.39][cut]
    const hem = length + 0.16 * (rear + 0.92) + 0.037 * cos(5 * a) + asym * side
    const y = mix(hem, 1.431 - 0.06 * rear, v)
    const ratio = 1 - v
    const fold = (0.021 * cos(13 * a + v) + 0.009 * cos(18 * a - 2 * v)) * (0.2 + 0.8 * ratio)
    const r = 0.22 + ratio * 0.121 + fold
    return [r * side, y, (0.133 + ratio * 0.166 + fold) * rear - 0.067 - 0.137 * ratio]
  }
  grid(near ? 40 : 16, near ? 11 : 6, drape, cut === 3 ? lining : cloth, cloakBind)
  for (const t of near ? [0.026, 0.064] : [0.034])
    ribbon(
      (u) => {
        const a = drape(u, t)
        a[0] *= 1.024
        a[2] *= 1.023
        return a
      },
      near ? 40 : 16,
      near ? (t < 0.04 ? 0.013 : 0.006) : 0.019,
      1,
      trim,
      cloakBind,
    )
  if (near) for (const s of [0, 1]) braid((v) => drape(s, v), 12, 0.0047, metal, cloakBind)
  const cover = (u, v) => {
    const a = mix(0.45, TAU - 0.45, u),
      d = 1 - v
    const r = 0.113 + 0.104 * d + 0.008 * sin(11 * a + 3 * v)
    return [
      r * sin(a),
      1.234 + 0.221 * v - 0.034 * cos(a) + 0.009 * cos(5 * a) + (cut === 0 ? sin(a) * 0.053 : 0) * d,
      (0.111 + 0.078 * d + 0.007 * cos(a * 10)) * cos(a) - 0.014,
    ]
  }
  if (cut === 0 || cut === 3) {
    grid(near ? 45 : 18, near ? 7 : 4, cover, satin, chest)
    // The brocade is turned under the arms. End the braid before the sleeve.
    for (const s of [0, 1]) {
      const panel = (t, a) => cover(s + (1 - 2 * s) * 0.094 * t, a)
      if (near) for (const a of [0.046, 0.14]) braid((t) => panel(t, a), 6, 0.0041, metal, chest)
      else ribbon((t) => panel(t, 0.071), 4, 0.015, 1, trim, chest)
    }
  }
  for (const s of sides) {
    const a = (cut === 0 ? 0.157 : 0.151) * s
    const y = 1.325 + (cut === 0 ? s * 0.032 : 0)
    bead(a, y, 0.153, 0.028, trim, chest, 1, 0.45)
    bead(a, y, 0.166, 0.018, gem, chest, 1, 0.55)
  }
  if (near)
    for (let j = 0; j < 2; j++)
      braid(
        (t) => [
          (t - 0.5) * 0.303,
          1.325 + (cut === 0 ? (t - 0.5) * 0.064 : 0) - (0.103 + j * 0.044) * 4 * t * (1 - t),
          0.167 + 0.028 * sin(PI * t),
        ],
        16,
        0.0036,
        trim,
        chest,
      )

  // The mask, backing and cowl have a separate neck pivot. The dark
  // interior remains inset at the eye line even in profile.
  const neck = (x, y) => [chest, head, ease((y - 1.447) / 0.1)]
  // Ease the silk over the crown. The upper darts follow the curve of
  // the skull. Below the ear fixing the cloth gathers under the chin.
  const hood = [
    [1.413, 0.087, 0.093, -0.008],
    [1.473, 0.096, 0.107, -0.005],
    [1.509, 0.087, 0.112, -0.002],
    [1.534, 0.091, 0.121, -0.002],
    [1.558, 0.098, 0.132, -0.008],
    [1.599, 0.105, 0.137, -0.013],
    [1.65, 0.111, 0.132, -0.024],
    [1.717, 0.11, 0.14, -0.031],
    [1.768, 0.099, 0.128, -0.035],
    [1.796, 0.078, 0.102, -0.037],
    [1.814, 0.047, 0.07, -0.039],
    [1.823, 0.019, 0.029, -0.041],
    [1.824, 0, 0, -0.041],
  ]
  grid(
    near ? 32 : 15,
    hood.length - 1,
    (u, v, j) => {
      const a = TAU * u
      const [y, w, d, z] = hood[j]
      const jaw = ease((1.64 - y) / 0.096)
      const dart = 0.031 * cos(7 * a + 2 * v) + 0.017 * cos(11 * a - 7 * v)
      const r = 1 + dart + jaw * (0.043 * sin(2 * a + j * 2) + 0.018 * cos(3 * a - j))
      const gather = jaw * (0.022 * abs(sin(a)) - 0.013 * cos(a) + 0.005 * sin(a * 2 + j))
      return [w * r * sin(a), y + gather, z + d * r * cos(a)]
    },
    lining,
    neck,
    true,
  )
  // Bias-cut scarf. Each fold rises to the fastening instead of the
  // concentric tubes left by a lathed collar.
  const cowl = (u, v) => {
    const a = u * TAU,
      overlap = sin(v * PI)
    const edge = 0.037 * abs(sin(a + 0.23)) - 0.014 * cos(a) + 0.014 * sin(a)
    const y = 1.406 + 0.102 * v + edge * (0.58 + 0.42 * v) + 0.006 * sin(a * 3 + v * 3)
    const pleat = cos(6 * PI * v + 2.6 * sin(a + 0.55) + 0.7 * sin(4 * a - v * 1.7))
    const r = 0.124 + 0.019 * overlap + 0.007 * pleat + 0.007 * sin(3 * a + v)
    return [r * sin(a), y, r * cos(a) - 0.003]
  }
  grid(near ? 32 : 16, near ? 15 : 6, cowl, cut === 0 || cut === 3 ? lace : satin, neck, true)
  if (near) braid((t) => cowl(t, 0.925), 32, 0.0027, trim, neck)
  bead(0, 1.39, 0.148, 0.017, trim, chest, 1.16, 0.45)
  bead(0, 1.39, 0.155, 0.011, gem, chest, 1.02, 0.48)
  // An inset eye backing keeps light off the interior of the hood.
  bead(0, 1.656, 0.067, 0.087, black, head, 0.586, 0.533, near ? 12 : 9)
  const visor = (x, y, z) => {
    const brow = ease((y - 1.785) / 0.069)
    const flare = [1.04, 0.72, 0.874, 0.668][cut]
    const socket = ease((0.158 - abs(x)) / 0.036) * ease((0.071 - abs(y - 1.657)) / 0.038)
    return [
      x * (0.695 + brow * 0.052 - socket * 0.086),
      1.657 + (y - 1.657) * (0.77 - 0.052 * socket) + brow * (flare - 1) * 0.124,
      z * 0.749 - 0.001 + brow * 0.058 * (1 - flare) + 0.004 * socket,
    ]
  }
  if (near && kit.veil) {
    for (const { g, tint } of kit.veil) {
      const pigment =
        tint === 0xe5ab54
          ? [metal, plumage, trim, metal][cut]
          : tint === 0xffdfa2
            ? rim
            : tint === 0x048069 || tint === 0x11313b
              ? gem
              : tint === 0xf4be65
                ? cut === 1
                  ? gem
                  : plumage
                : trim
      part(g, pigment, head, visor)
    }
  } else {
    // Reuse the eye shape and tipped cheeks on the inexpensive distance
    // mesh. This is also the fallback if the workshop is unavailable.
    for (const s of sides) {
      const lens = (u, v) => {
        const a = u * TAU,
          j = cos(a),
          k = sin(a)
        const x = 0.076 + j * (0.047 + 0.034 * v)
        const y =
          1.659 +
          (0.013 + 0.017 * v) * j +
          k * (0.018 + 0.097 * v) -
          0.027 * v * ease((-k - 0.43) * 1.91) * ease(1 - abs(j + 0.39) * 1.6)
        return visor(x * s, y, 0.201 - 0.102 * (x / 0.162) ** 2 + 0.019 * sin(v * PI))
      }
      grid(16, 4, lens, cut === 1 ? plumage : metal, head, true, s > 0)
      if (cut === 1) ribbon((t) => lens(t, 0), 15, 0.013, 1, rim, head)
      for (let j = 0; j < 3; j++) {
        const a = 0.021 + 0.036 * j
        grid(
          2,
          2,
          (u, v) =>
            visor(
              (a + 0.043 * u + v * (0.063 - 0.017 * j)) * s,
              1.69 + 0.047 * sin(PI * u) + v * (0.132 - 0.022 * j),
              0.213 - 0.017 * j - 0.132 * v,
            ),
          j === 1 ? plumage : trim,
          head,
          false,
          s < 0,
        )
      }
    }
    bead(0, 1.637, 0.137, 0.021, metal, head, 3.95, 1.61)
    bead(0, 1.728, 0.166, 0.026, trim, head, 1.26, 0.65)
    bead(0, 1.729, 0.18, 0.018, gem, head, 1.26, 0.5)
  }
  // Each almond of smoked glass fits behind its own chased rim. The
  // shroud farther back stays dark when seen through the side opening.
  if (near && kit.veil)
    for (const s of sides) {
      grid(
        16,
        3,
        (t, v) => {
          const a = t * TAU,
            c = cos(a),
            h = sin(a)
          const x = 0.076 + 0.05 * c * v
          const y = 1.658 + v * (0.014 * c + 0.019 * h * (0.43 + 0.57 * abs(h)))
          const arc = 0.188 - 0.102 * (x / 0.162) ** 2 + 0.02 * Math.exp(-780 * x * x)
          return visor(s * x, y, arc + 0.004 - 0.011 * v * v)
        },
        black,
        head,
        true,
        s > 0,
      )
      // A leather stay joins each ear fitting to the back of the hood.
      grid(
        12,
        2,
        (t, v) => {
          const a = 1.04 + 2.105 * t
          const r = 0.119 + 0.003 * sin(v * PI)
          return [s * r * sin(a), 1.648 + 0.022 * v + 0.015 * sin(t * PI), 0.141 * cos(a) - 0.023]
        },
        leather,
        head,
        false,
        s < 0,
      )
    }

  // Enamel combs and an asymmetric quill distinguish the silhouettes.
  if (cut === 0 || cut === 2) {
    const s = cut === 0 ? -1 : 1
    for (let j = 0; j < (cut === 0 ? 2 : 3); j++) {
      const plume = (u, v) => {
        const h = 0.197 - j * 0.034,
          x = 0.106 + v * (0.043 + j * 0.036) + 0.018 * sin(PI * v)
        const w = sin(PI * v) ** 0.61
        return [
          s * (x + (u - 0.5) * 0.049 * w),
          1.702 + v * h,
          0.057 - 0.122 * v * v - 0.026 * j + 0.012 * w * abs(2 * u - 1),
        ]
      }
      grid(near ? 4 : 2, near ? 12 : 6, plume, j === 1 ? trim : plumage, head, false, s < 0)
      if (near) braid((t) => plume(0.5, t), 10, 0.0027, rim, head)
    }
  } else {
    const circlet = (t, y) => [0.122 * sin(t * TAU), y, 0.148 * cos(t * TAU) - 0.034]
    shell(
      [
        [1.717, 0.124, 0.15, 0, -0.034],
        [1.741, 0.12, 0.146, 0, -0.034],
      ],
      satin,
      head,
    )
    if (near) for (const y of [1.717, 1.741]) braid((t) => circlet(t, y), 24, 0.0035, trim, head)
  }
  for (const s of sides) {
    bead(s * 0.111, 1.641, 0.048, 0.024, metal, head, 1.4, 1)
    bead(s * 0.13, 1.641, 0.051, 0.014, gem, head, 1.3, 0.96)
    if (near && (cut === 0 || cut === 3)) {
      braid(
        (t) => [s * (0.129 + 0.015 * t), 1.637 - 0.078 * t, 0.045 + 0.013 * t],
        5,
        0.003,
        metal,
        head,
      )
      bead(s * 0.144, 1.552, 0.058, 0.011, gem, head, 1.75, 1)
    }
  }

  // Personal implements share the glove transform through joint 15.
  // Coordinates here are relative to the grip rather than the floor.
  if (!visitor) {
    // Rigid props don't need a second skin influence. With zero blend,
    // its joint index describes which card, watch hand or page is moving.
    const card = (x, y, z, w, h, turn, tint, rank) => {
      const hinge = rank === undefined ? prop : [prop, rank + 2, 0]
      function panel(u, v, f = 1, depth = 0) {
        const a = (u - 0.5) * w * f,
          b = h * (v - 0.5) * f + 0.5 * h
        return [x + a * cos(turn) - b * sin(turn), y + b * cos(turn) + a * sin(turn), z + depth]
      }
      // A double-sided plane with applied ink. Rims are inset rather than
      // stacked to avoid bright coplanar edges in motion.
      grid(1, 1, (u, v) => panel(u, v), tint, hinge)
      if (rank === undefined) return
      if (near) {
        grid(1, 1, (u, v) => panel(u, v, 0.904, 0.0011), trim, hinge)
        grid(1, 1, (u, v) => panel(u, v, 0.852, 0.0017), tint, hinge)
        for (const s of sides)
          grid(
            1,
            1,
            (u, v) =>
              panel(0.5 + s * 0.32 + (u - v) * 0.052, 0.5 + s * 0.34 + (u + v - 1) * 0.046, 1, 0.002),
            tint === ivory ? print : trim,
            hinge,
          )
        grid(
          1,
          1,
          (u, v) => panel(0.5 + (u - v) * 0.145, 0.5 + (u + v - 1) * 0.17, 1, -0.001),
          trim,
          hinge,
        )
      }
      grid(
        1,
        1,
        (u, v) => panel(0.5 + (u - v) * 0.145, 0.5 + (u + v - 1) * 0.17, 0.94, 0.0023),
        tint === ivory ? print : metal,
        hinge,
      )
    }
    if (cut === 0) {
      for (let j = -2; j <= 2; j++)
        card(
          0.013 * j,
          -0.006,
          0.006 * j,
          0.068,
          0.133,
          -0.288 * j,
          j === -2 || j === 2 ? ivory : lining,
          j,
        )
    }
    if (cut === 1) {
      const pendant = (r, z) => [0, 0.053, z, r]
      bead(...pendant(0.059, 0), metal, prop, 1, 0.414)
      bead(...pendant(0.05, 0.011), lining, prop, 1, 0.38)
      bead(...pendant(0.043, 0.026), ivory, prop, 1, 0.224)
      bead(0, 0.121, 0, 0.012, metal, prop, 1.35, 0.79)
      // Preserve the workshop bind pose and baked contact shades.
      for (let i = 0; i < (near ? 2 : 1); i++) {
        const t = i ? 2.35 : 0.68
        braid((s) => [0.032 * s * sin(t), 0.053 + 0.032 * s * cos(t), 0.036], 2, 0.003, ink, [
          prop,
          7 + i,
          0,
        ])
      }
      if (near) {
        for (let j = 0; j < 12; j++)
          bead(
            0.037 * sin((j * PI) / 6),
            0.053 + 0.037 * cos((j * PI) / 6),
            0.032,
            0.0025,
            ink,
            prop,
            1,
            0.8,
            6,
          )
        braid(
          (t) => [-0.011 - 0.022 * sin(t * PI), 0.114 - 0.18 * t, 0.003 - 0.026 * sin(t * PI)],
          14,
          0.003,
          metal,
          prop,
        )
        grid(1, 1, (u, v) => [0.0025 * (u - 0.5), 0.046 + 0.041 * v, 0.039], print, [prop, 5, 0])
        bead(0, 0.053, 0.04, 0.0045, trim, prop, 1, 0.65, 6)
      }
    }
    if (cut === 2) {
      card(-0.038, -0.012, 0.007, 0.187, 0.108, 0.1, ivory)
      if (near)
        for (const s of sides)
          braid(
            (t) => [-0.044 + s * 0.089 * t, 0.042 + 0.046 * t + s * 0.009 * t, 0.01],
            2,
            0.0017,
            trim,
            prop,
          )
      bead(-0.044, 0.042, 0.016, 0.022, print, prop, 1, 0.349)
      bead(-0.044, 0.042, 0.023, 0.013, trim, prop, 0.93, 0.35)
    }
    if (cut === 3) {
      // The dark covers and paper leaves open at a shallow angle.
      for (const s of sides) {
        const page = (u, v, k = 0) => [
          s * (0.133 - 0.004 * k) * u,
          0.175 * v + 0.003 * k,
          0.052 * u + 0.016 * (1 - k),
        ]
        grid(1, 1, (u, v) => page(u, v), leather, prop, false, s < 0)
        grid(1, 1, (u, v) => page(u, 0.96 * v, 1), ivory, prop, false, s > 0)
        for (const v of [0, 1]) grid(1, 1, (u, k) => page(u, v * (1 - 0.04 * k), k), lace, prop)
        grid(1, 1, (k, v) => page(1, v * (1 - 0.04 * k), k), lace, prop)
        if (near) {
          // On the reader's side rows of ink follow the paper plane.
          for (let j = 0; j < 7; j++) {
            const y = 0.19 + j * 0.091
            grid(
              1,
              1,
              (u, v) => page(0.14 + (0.71 - 0.13 * sin(j * 1.7)) * u, y + 0.018 * v, 1.1),
              ink,
              prop,
            )
          }
          for (const v of [0.105, 0.895])
            grid(1, 1, (u, t) => page(0.103 + 0.794 * u, v + 0.012 * t, -0.125), trim, prop)
          for (const u of [0.103, 0.885])
            grid(1, 1, (t, v) => page(u + 0.012 * t, 0.109 + 0.796 * v, -0.125), trim, prop)
        }
        grid(1, 1, (u, v) => page(0.5 + 0.18 * (u - v), 0.5 + 0.187 * (u + v - 1), -0.11), trim, prop)
        grid(
          1,
          1,
          (u, v) => page(0.5 + 0.143 * (u - v), 0.5 + 0.14 * (u + v - 1), -0.21),
          leather,
          prop,
        )
        grid(1, 1, (u, v) => page(0.5 + 0.052 * (u - v), 0.5 + 0.054 * (u + v - 1), -0.31), gem, prop)
      }
      if (near) {
        // A loose leaf curls with a short lag at the top corner.
        const leaf = (u, v, d = 0) => [0.124 * u, 0.012 + 0.163 * v, 0.048 * u - 0.004 - d]
        const paper = [prop, 6, 0]
        grid(10, 5, (u, v) => leaf(u, v), ivory, paper)
        for (let i = 0; i < 6; i++)
          grid(
            6,
            1,
            (u, v) => leaf(0.14 + u * (0.64 + 0.087 * cos(i)), 0.18 + 0.096 * i + 0.018 * v, 0.0013),
            ink,
            paper,
          )
      }
      braid((t) => [0, 0.187 * t, 0.017], 3, 0.01, leather, prop)
    }
  }

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('seam', new T.Uint8BufferAttribute(bindings, 4))
  g.setIndex(triangles)
  g.computeVertexNormals()
  const a = g.attributes.normal.array
  const quantized = new Int16Array(a.length)
  for (let i = 0; i < a.length; i++) quantized[i] = Math.round(32767 * a[i])
  g.setAttribute('normal', new T.BufferAttribute(quantized, 3, true))
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.972, 0), 1.25)
  // A changed kit or a fallback mesh must never sample a different suit's
  // occlusion. Include position and connectivity in the bake signature.
  // Sub-millimetre rounding tolerates small JS engine differences in
  // the last bit of sine and cosine. Use integer indices independently.
  let signature = 2166136261
  for (const x of g.attributes.position.array)
    signature = Math.imul(signature ^ Math.round(x * 10000), 16777619)
  for (const x of g.index.array) signature = Math.imul(signature ^ x, 16777619)
  g.userData.signature = signature >>> 0
  if (distant) {
    // The gallery mesh reuses all buffers including the signed light bake.
    // Sharing the binding attribute also handles a bake arriving mid-frame.
    const low = new T.BufferGeometry()
    for (const [name, attribute] of Object.entries(g.attributes)) low.setAttribute(name, attribute)
    low.setIndex(distant)
    low.boundingSphere = g.boundingSphere
    gallery.set(cut, low)
  }
  return g
}

// The upper four bits of the pigment byte are free. Store the workshop's
// local contact shading there, with zero meaning completely exposed.
function shadeSuit(g, entry) {
  const { seam } = g.attributes
  if (entry?.signature !== g.userData.signature || entry.count !== seam.count) return
  for (let i = 0; i < seam.count; i++) {
    const shade = (entry.bytes[i >> 1] >> (4 * (i % 2))) & 15
    seam.array[4 * i + 3] = (seam.array[4 * i + 3] & 15) | (shade << 4)
  }
  seam.needsUpdate = true
}

// A held piece borrows the wearer's grip and shader. Its origin is the
// middle of the gloved fingers. Keep one draw even for the layered cake.
function serviceWare(T, item) {
  const positions = [],
    normals = [],
    bindings = [],
    indices = []
  function part(g, pigment, x, y, z = 0) {
    const first = bindings.length / 4
    g.translate(x, y, z)
    positions.push(...g.attributes.position.array)
    normals.push(...g.attributes.normal.array)
    for (let j = 0; j < g.attributes.position.count; j++) bindings.push(15, 15, 255, pigment)
    for (const index of g.index.array) indices.push(index + first)
  }
  function turn(pigment, profile, x, y, n = 20) {
    part(
      new T.LatheGeometry(
        profile.map(([r, h]) => new T.Vector2(r, h)),
        n,
      ),
      pigment,
      x,
      y,
    )
  }
  function ring(x, y, radius, wire, dye = metal, z = 0) {
    part(new T.TorusGeometry(radius, wire, 5, 20).rotateX(PI / 2), dye, x, y, z)
  }
  // A lower-detail companion to the first-person tea service. Copy its
  // glazes, layered pastry and brass compass, scaled to read across a table.
  const x = -0.061
  if (item === 'cake') {
    const box = (w, y, h, pigment) => part(new T.BoxGeometry(w, h, w), pigment, x, y)
    box(0.114, -0.048, 0.004, lace)
    box(0.102, -0.039, 0.016, ivory)
    box(0.104, -0.033, 0.003, metal)
    for (let i = 0; i < 3; i++) {
      const y = -0.033 + 0.031 * i
      box(0.096, y + 0.007, 0.014, sponge)
      box(0.095, y + 0.019, 0.01, ivory)
      box(0.096, y + 0.0275, 0.007, ganache)
    }
    box(0.098, 0.062, 0.007, ganache)
    for (let i = -2; i <= 2; i++)
      part(new T.SphereGeometry(0.0084, 6, 4), ivory, x + 0.016 * i, 0.066, 0.033)
    for (let i = 0; i < 3; i++) {
      const r = 0.019 - i * 0.004
      part(new T.SphereGeometry(r, 9, 5).scale(1, 0.42, 1), ivory, x, 0.067 + 0.006 * i)
    }
    part(new T.SphereGeometry(0.014, 9, 6), print, x, 0.09)
    part(
      new T.SphereGeometry(0.008, 7, 4).scale(1.76, 0.34, 0.77).rotateZ(-0.4),
      foliage,
      x - 0.017,
      0.09,
    )
    part(new T.CylinderGeometry(0.0014, 0.0014, 0.028, 5).rotateZ(-0.52), foliage, x + 0.006, 0.107)
  } else {
    const tea = item === 'tea',
      coffee = item === 'coffee'
    const glaze = tea ? ivory : coffee ? jade : cobalt
    const band = tea ? jade : coffee ? ivory : ink
    turn(
      glaze,
      [
        [0, -0.061],
        [0.041, -0.061],
        [0.041, -0.052],
        [0.037, -0.05],
        [0.049, -0.03],
        [0.06, 0.036],
        [0.062, 0.054],
        [0.057, 0.054],
        [0.055, 0.034],
        [0, 0.034],
      ],
      x,
      0,
      16,
    )
    turn(
      band,
      [
        [0.0607, 0.036],
        [0.0626, 0.052],
      ],
      x,
      0,
      16,
    )
    turn(
      metal,
      [
        [0.0417, -0.06],
        [0.0417, -0.056],
      ],
      x,
      0,
      16,
    )
    turn(
      metal,
      [
        [0.0604, 0.031],
        [0.0609, 0.036],
      ],
      x,
      0,
      16,
    )
    ring(x, 0.055, 0.059, 0.003, rim)
    part(new T.TorusGeometry(0.016, 0.00165, 5, 14), metal, x, -0.001, 0.055)
    part(
      new T.CylinderGeometry(0.012, 0.012, 0.003, 4).rotateX(PI / 2).scale(0.707, 1.12, 1),
      rim,
      x,
      -0.001,
      0.055,
    )
    const drink = tea ? honey : coffee ? ganache : spring
    part(new T.CylinderGeometry(0.056, 0.056, 0.005, 16), drink, x, 0.038)
    if (tea) {
      part(new T.CylinderGeometry(0.019, 0.019, 0.004, 14), lemon, x + 0.013, 0.043, -0.014)
      for (let i = 0; i < 3; i++)
        part(
          new T.BoxGeometry(0.036, 0.0015, 0.0015).rotateY((i * PI) / 3),
          ivory,
          x + 0.013,
          0.045,
          -0.014,
        )
    } else if (coffee) {
      part(new T.TorusGeometry(0.039, 0.003, 4, 14, 5.36).rotateX(PI / 2), sponge, x, 0.04)
      part(new T.TorusGeometry(0.026, 0.002, 4, 12, 3.7).rotateX(PI / 2), ivory, x, 0.04)
    } else {
      for (const s of sides)
        part(
          new T.BoxGeometry(0.027, 0.012, 0.023).rotateY(s * 0.48).rotateX(s * 0.23),
          rim,
          x + s * 0.02,
          0.04,
          -s * 0.008,
        )
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('seam', new T.Uint8BufferAttribute(bindings, 4))
  g.setIndex(indices)
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 1.24, 0.19), 1)
  return g
}

const vertexShader = `
attribute vec4 seam;
uniform mat4 joints[16];
uniform vec4 palette[24];
uniform float sway;
uniform vec4 seat;
uniform vec3 tailoring;
uniform vec4 motion;
varying vec3 N, at;
varying vec4 localPoint, dye;
void main(){
  float blend=seam.z/255.;
  vec3 source=position;
  vec3 orientation=normal;
  // The four digits share the wrist joint. Follow their arc length
  // when opening. The opposing thumb travels out rather than down.
  if(motion.w*source.x>0.){
    if(seam.x==13. || seam.x==14.){
      float amount=abs(motion.w)*blend;
      source.x+=sign(motion.w)*.032*amount*blend;
      source.y-=.006*amount;
      source.z+=(source.z-.098)*.68*amount;
    }else if((seam.x==11. || seam.x==12.) && seam.y==seam.x+2.){
      float finger=abs(motion.w)*(1.-smoothstep(.652,.721,position.y));
      source.x+=sign(motion.w)*.028*finger;
      source.y-=.024*finger;
      source.z+=(source.z-.098)*.51*finger;
      source.z+=.024*abs(motion.w)*smoothstep(.128,.155,position.z)*(1.-smoothstep(.699,.746,position.y));
    }
  }
  mat4 skin=joints[int(seam.x)]*(1.-blend)+joints[int(seam.y)]*blend;
  if(seam.x==2. && source.y>1.702){
    if(source.z<.06 && abs(source.x)>.104) source.y+=tailoring.x*smoothstep(1.702,1.898,source.y);
    else if(source.z>.034){
      float flare=tailoring.z*smoothstep(1.702,1.797,source.y);
      source.x*=1.+flare;
      source.y+=.137*flare;
    }
  }
  if(seam.x==0. && source.z<-.056)source.y+=tailoring.y*(1.-smoothstep(.19,.91,source.y));
  if(seam.x==15. && seam.y<9.){
    if(seam.y==6.){
      float bend=motion.z+.14*sin(motion.z)*(source.y*6.-.6);
      float u=source.x/.124;
      float depth=source.z-.048*u+.004;
      source.x=source.x*cos(bend)+depth*sin(bend);
      source.z=(.048*u-.004)*abs(cos(bend))-.051*u*sin(bend)
        -.01*sin(3.14159*u)*sin(bend)+depth*cos(bend);
      source.y+=.024*u*sin(bend);
      orientation.xz=mat2(cos(bend),-sin(bend),sin(bend),cos(bend))*orientation.xz;
    }else{
      vec2 pivot=(seam.y==5. || seam.y>=7.)?vec2(0.,.053):vec2(.013*(seam.y-2.),-.006);
      float a=seam.y==5.?motion.y:(seam.y-2.)*motion.x;
      if(seam.y==7.)a=.68-motion.x;
      if(seam.y==8.){
        source.xy=pivot+.67*(source.xy-pivot);
        a=2.35-motion.z;
      }
      mat2 twist=mat2(cos(a),sin(a),-sin(a),cos(a));
      source.xy=pivot+twist*(source.xy-pivot);
      orientation.xy=twist*orientation.xy;
    }
  }
  vec3 pos=(skin*vec4(source,1.)).xyz;
  // The skirt and back hem lag the change of weight by a fraction of a step.
  if(seam.x==0. && position.z<-.06 && position.y<1.){
    pos.z+=sway*(.023*position.x-.036)*(1.-position.y);
  }
  // Gather the coat onto the cushion. The pelvis and knees retain
  // their full range while the long back hem tucks underneath.
  if(seat.x>0. && seam.x<2. && position.y<1.49){
    vec3 folded=pos;
    float tuck=1.-smoothstep(.71,1.46,position.y);
    folded.z=max(pos.z,-.142+.023*(position.z+.18)+.034*tuck);
    folded.y=max(pos.y,seat.y+.006+.017*position.y);
    if(position.y>.704 && position.y<.983 && position.z>.013){
      float front=smoothstep(.013,.114,position.z);
      folded.z=max(folded.z,position.z+(.983-position.y)*.48*front);
      float slope=seat.w>.08 ? .348 : .122;
      folded.y=max(folded.y,seat.y+front*(.208-slope*max(0.,folded.z-.112)));
    }else if(position.y<=.704 || position.z<-.019){
      float gather=1.-smoothstep(.446,.986,position.y);
      folded.x=mix(folded.x,.467*position.x,gather);
      folded.z=mix(folded.z,-.083+.019*position.x,gather);
      folded.y=max(folded.y,seat.y+.011+.033*position.y);
    }
    pos=mix(pos,folded,seat.x);
  }
  // The upholstery rounds away under the thigh. Project lower cloth
  // onto that corner instead of cutting the knee through the apron.
  if(seat.x>0. && seam.x>=3. && seam.x<9.){
    vec2 q=pos.zy-seat.zy+seat.w;
    vec2 corner=max(q,0.);
    float len=length(corner);
    float inset=seat.w-len-min(0.,max(q.x,q.y));
    float side=smoothstep(-.035,.035,q.x-q.y);
    vec2 push=len>.0001 ? corner/len : vec2(side,1.-side);
    pos.zy+=smoothstep(.52,1.,seat.x)*max(0.,inset)*push;
  }
  // Only the free end of a quill bends. Keep the metal setting rigid.
  if(seam.x==2. && abs(position.x)>.104 && position.y>1.73 && position.z<.06){
    float tip=smoothstep(1.73,1.898,position.y);
    pos.z+=tip*sway*.032;
    pos.x+=tip*sway*.011;
  }
  // Costume heights and shoulder breadths vary independently.
  mat3 model=mat3(modelMatrix);
  vec3 squareScale=vec3(dot(model[0],model[0]),dot(model[1],model[1]),dot(model[2],model[2]));
  N=model*((mat3(skin)*orientation)/squareScale);
  dye=palette[int(mod(seam.w,16.))];
  dye.rgb*=1.-floor(seam.w/16.)*.050;
  // A rigid service piece uses the spare weight byte as a flag. Unlike
  // the baked garment its pigment can address all twenty-four colours.
  if(seam.x==15. && seam.y==15. && seam.z==255.)dye=palette[int(seam.w)];
  // Keep the material selector in the spare interpolator lane.
  // Nothing extra travels with a mesh, including on the distance rigs.
  float panel=mod(seam.w,16.);
  if(panel==0.&&seam.x>=9.&&seam.x<13.)panel=16.;
  if(seam.x==2.&&(panel==2.||panel==3.||panel==14.))panel=17.;
  if(seam.x==15.)panel=20.;
  localPoint=vec4(position,panel);
  if(seam.x==15.)localPoint.y+=1.24;
  vec4 world=modelMatrix*vec4(pos,1.);
  at=world.xyz;
  gl_Position=projectionMatrix*viewMatrix*world;
}`

const fragmentShader = `
uniform sampler2D nap, sunlight;
uniform float daylight, chill, ornate;
uniform vec3 houseLight, houseDirection;
varying vec3 N, at;
varying vec4 localPoint, dye;
float gardenLight(vec3 p){
  vec2 uv=(p.xz+p.y*vec2(53.,84.)/83.-vec2(-18.,34.))/vec2(48.,64.);
  float h=dot(texture2D(sunlight,vec2(uv.x,1.-uv.y)).rg,vec2(31.875,.12451172));
  return smoothstep(-.095,-.032,p.y-h);
}
float seamDistance(vec2 p,vec2 a,vec2 b){
  vec2 ab=b-a;
  vec2 v=p-a;
  return length(v-ab*clamp(dot(v,ab)/dot(ab,ab),0.,1.));
}
// Half of the house crest mirrored across the back seam. Work in the
// crest's original 60 x 68 coordinates. The embroidery bends with the
// cloth and its coverage softens below the size of a screen pixel.
float embroidery(vec2 xy,float footprint){
  vec2 p=vec2(abs(xy.x),1.147-xy.y)*194.+vec2(0.,34.);
  vec2 elbow=vec2(25.,22.);
  float edge=min(seamDistance(p,vec2(0.,2.),elbow),seamDistance(p,elbow,vec2(0.,66.)));
  edge=min(edge,seamDistance(p,elbow,vec2(0.,56.)));
  edge=min(edge,seamDistance(p,vec2(0.,10.),vec2(18.,25.)));
  edge=min(edge,seamDistance(p,vec2(0.,22.),elbow));
  edge=min(edge,seamDistance(p,vec2(0.,2.),vec2(0.,66.)));
  vec2 star=abs(p-vec2(0.,28.));
  float light=max(max(star.x,star.y)*.256+min(star.x,star.y)-4.,0.);
  float aa=clamp(footprint,.19,2.48);
  float stroke=1.-smoothstep(max(0.,.76-.64*aa),.74+.56*aa,edge);
  float fill=1.-smoothstep(.02,.77+.28*aa,light);
  return max(stroke,fill)*(1.-smoothstep(1.01,2.65,aa));
}
// Screen-space coverage of the pressed seam and its two lighter edges.
// The closest stitch is about a millimetre across on the garment.
vec3 seamColour(vec3 col,float x,float px,float weight){
  float d=abs(x);
  float shadow=1.-smoothstep(.0006,.0023+px,d);
  float gold=1.-smoothstep(0.,.0017+px,abs(d-.004));
  return col+weight*(vec3(.036,.021,.012)*gold-.52*col*shadow);
}
void main(){
  vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
  vec3 v=normalize(cameraPosition-at);
  vec3 p=localPoint.xyz;
  float panel=floor(localPoint.w+.5);
  vec3 lightdir=normalize(mix(vec3(-.57,.73,.56),vec3(-.53,.83,-.84),daylight));
  vec3 key=mix(vec3(1.,.767,.523),vec3(.52,.73,.97),chill);
  vec3 sky=mix(vec3(.58,.67,.79),vec3(.44,.65,.91),chill);
  float surface=dye.a;
  float sun=1.;
  if(daylight>.1)sun=gardenLight(at+.027*n);
  vec3 col=dye.rgb;
  float fuzz=1.;
  if(ornate>.5){
    vec2 uv=vec2(p.x+.48*p.z,p.y+.19*p.z);
    vec3 weft=texture2D(nap,uv*1.36).xyz;
    if(weft.z<.05)weft=vec3(.5,.5,.64);
    weft-=vec3(.5,.5,.64);
    float px=length(fwidth(uv));
    float fine=1.-smoothstep(.0028,.0074,px);
    float cloth=surface<.5||surface>4.5?.71:.099;
    n=normalize(n+weft.xxy*cloth);
    fuzz=1.+.44*weft.z;
    if(p.z<-.19&&surface<.5&&abs(p.x)<.162&&abs(p.y-1.147)<.194){
      float braid=embroidery(p.xy,px*165.);
      col=mix(col,vec3(.525,.287,.105),braid*.69);
    }
    if(surface>4.5||panel==16.){
      // Jacquard diamonds follow the rest pose, even through a sharp
      // bend of the elbow. Keep the pattern quieter than its piping.
      vec2 q=abs(fract(vec2(abs(p.x)+.48*p.z,uv.y)*vec2(17.,12.)+.5)-.5);
      float edge=min(abs(dot(q,q)-.036)*1.84,abs(q.x+q.y-.485));
      float leaf=1.-smoothstep(.002,.042+11.*px,edge);
      col*=1.+(.246*leaf-.047)*fine;
    }
    if(panel==16.){
      // A bias cut around the elbow gathers just above the cuff.
      float x=abs(p.x)-.256+.04*smoothstep(1.061,1.363,p.y);
      float z=p.z-.086+.106*smoothstep(.831,1.04,p.y)-.02*smoothstep(1.06,1.342,p.y);
      col=seamColour(col,x-.45*z,px,fine);
      float y=p.y+.36*x+.24*z;
      float ridge=max(0.,1.-7.*abs(y-.995));
      col*=1.+fine*.17*ridge*sin(127.*y+1.61*sin(27.*y+7.*x));
    }else if(panel==1.&&p.y>1.47){
      col=seamColour(col,abs(p.x)-.029-.62*(1.819-p.y),px,fine);
    }else if(panel==6.){
      float dart=abs(fract((p.z-.098)*54.+.5)-.5);
      float hand=step(.244,abs(p.x))*max(0.,1.-38.*abs(p.y-.742));
      col+=vec3(.051,.026,.016)*(1.-smoothstep(.018,.18,dart))*hand*fine;
    }else if(panel==17.&&p.y<1.636){
      // Darken the valleys of the chased plate, keeping the high rims.
      col*=.91+.18*weft.x+.123*cos(378.*abs(p.x)-137.*p.y)*fine;
    }
  }
  float front=clamp(dot(n,v),0.,1.);
  float diffuse=max(0.,dot(lightdir,n))*sun;
  float kick=max(0.,dot(n,normalize(vec3(.76,.52,-.69))));
  float fill=max(0.,dot(n,normalize(vec3(.15,.45,1.))));
  float sheen=pow(1.-front,3.);
  float spec=max(0.,dot(n,normalize(lightdir+v)));
  float shade=.52+.48*smoothstep(.02,1.49,p.y);
  // Local occlusion beneath the collar and belt.
  if(p.y>.28){
    shade*=1.-.18*exp(-abs(p.y-1.372)*18.);
    shade*=1.-.14*exp(-abs(p.y-.985)*25.);
  }else if(surface>1.5)shade=1.;
  vec3 illumination=sky*(.18+.29*max(0.,n.y)+.31*kick)
        +key*(.13+.19*fill+diffuse*(1.16+daylight*1.42));
  vec3 rgb=col*illumination;
  if(panel==7.){
    // Glints stand out against the dark glass under each raised rim.
    rgb=col+sky*(.008*fill+.055*sheen+.164*pow(spec,58.));
  }else if(surface<.5||surface>4.5){
    rgb+=sheen*(sky*(.043+.11*kick)+.11*key*diffuse);
    rgb+=key*pow(spec,18.)*.017;
    rgb+=col*key*.57*pow(kick,4.);
    rgb*=fuzz;
  }else if(surface<1.5){
    rgb+=key*(.051*pow(spec,22.)+.042*sheen)+sky*.07*kick*sheen;
  }else if(surface<3.5){
    // Gilt catches banks of high glass and a low reflected brass rail.
    vec3 r=reflect(-v,n);
    float pane=smoothstep(.38,.65,abs(r.x))*(1.-smoothstep(.11,.46,abs(r.y-.41)));
    float rail=pow(max(0.,1.-abs(r.y+.16)*6.),2.);
    float edge=max(dot(r,normalize(vec3(.87,.55,.23))),0.);
    float distant=smoothstep(2.2,6.,length(cameraPosition-at));
    float shine=(1.76*pow(spec,73.)*sun+pow(edge,24.))*(1.-.68*distant);
    rgb=col*(.14+.61*diffuse+.17*fill+.93*rail+1.96*pane+1.11*sheen);
    rgb+=col*(.48*sky*max(r.y,0.)+.25*kick)+vec3(.98,.91,.73)*shine;
    if(surface>2.5)rgb+=col*1.24*pow(max(dot(r,-lightdir),0.),3.)+sky*.22*sheen;
    rgb=mix(rgb,col*(.22+.58*diffuse+.26*fill+.31*kick),.65*distant);
  }
  // The first moment already contains the strength of the dominant
  // bounce. A room lit uniformly from all directions has zero moment.
  rgb*=shade*houseLight*(1.+.22*dot(n,houseDirection));
  rgb=rgb*(1.+rgb*.128)/(1.+rgb*.833);
  gl_FragColor=vec4(rgb,1.);
  #include <colorspace_fragment>
}`

const contactVertex = `
varying vec2 v;
#ifdef CROWD
attribute vec4 feet;
attribute vec3 pressure, lightAngle;
varying vec4 sole;
varying vec2 strength;
varying vec3 projection;
varying float transfer;
#endif
void main(){
  v=position.xy;
  vec4 pos=vec4(position,1.);
  #ifdef CROWD
    sole=feet;
    strength=pressure.xy;
    transfer=pressure.z;
    projection=lightAngle;
    pos=instanceMatrix*pos;
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*pos;
}`
const contactFragment = `
#ifdef CROWD
varying vec4 sole;
varying vec2 strength;
varying vec3 projection;
varying float transfer;
#else
uniform vec4 sole;
uniform vec2 strength;
uniform vec3 projection;
uniform float transfer;
#endif
varying vec2 v;
void main(){
  vec2 q=vec2(v.x,-v.y);
  if(transfer>0.){
    // A seated figure bears weight on the cushion. Keep the contact
    // within the padded area, especially on the small dining chairs.
    vec2 seat=vec2(q.x*3.73,(q.y-.026)*4.43);
    vec2 lap=vec2((abs(q.x)-.122)*9.6,(q.y-.161)*6.9);
    float edge=(1.-smoothstep(.185,.286,abs(q.y)))*(1.-smoothstep(.223,.32,abs(q.x)));
    float alpha=.748*exp(-dot(seat,seat))+.45*exp(-dot(lap,lap));
    gl_FragColor=vec4(.009,.005,.006,min(.875,alpha)*edge*transfer);
    #include <colorspace_fragment>
    return;
  }
  vec2 l=(q-sole.xy)*vec2(9.7,5.34),r=(q-sole.zw)*vec2(9.7,5.34);
  float contact=strength.x*exp(-1.13*dot(l,l))+strength.y*exp(-1.13*dot(r,r));
  vec2 blur=q*vec2(2.23,1.99);
  float ambient=.49*exp(-1.33*dot(blur,blur));
  vec2 shadow=projection.xy;
  float t=clamp(dot(shadow,q)/max(.001,dot(shadow,shadow)),0.,1.);
  vec2 off=(q-shadow*t)/(mix(.19,.33,t));
  float castShade=.39*exp(-1.44*dot(off,off))*projection.z;
  gl_FragColor=vec4(.009,.005,.006,clamp(contact+ambient+castShade,0.,.91)*-transfer);
  #include <colorspace_fragment>
}`

// A stride is the distance between two heel strikes of the same foot.
// Plant for 55% of it. While planted, dz/distance is exactly -1. Both
// ends of the swing join that line at the same velocity.
const strideLength = 1.043,
  stance = 0.55,
  hipHeight = 0.885,
  knee = 0.449,
  ankle = 0.094
const thigh = hipHeight - knee,
  shin = knee - ankle
function footPath(metres, side) {
  const c = metres / strideLength + side * 0.5
  const phase = c - Math.floor(c)
  const t = clamp((phase - stance) / (1 - stance))
  const sweep = sin(t * PI)
  const pitch = 0.219 * sin(TAU * t) * sweep
  const rise = 0.081 * sweep * sweep
  return { z: strideLength * (stance * 0.5 - phase + ease(t)), pitch, rise }
}

// A bounded lane needs an actual last step. Place alternating support
// points along its length, and across each turn to face a destination.
// One boot stays planted at a fixed world point through every transition.
function contact(progress, count, i) {
  const index = progress * count
  const step = Math.round(index)
  if (step % 2 !== i) return { at: step / count, air: 0 }
  // The opening and closing swings each travel half a stride.
  const start = max(0, step - 0.5),
    end = min(count, step + 0.5)
  const air = clamp(((index - start) / (end - start) - 0.046) / 0.908)
  const before = max(0, step - 1) / count
  const after = min(count, step + 1) / count
  return { at: mix(before, after, ease(air)), air }
}
export function laneFeet(pose, seed, scale) {
  const { turn, metres, distance } = pose
  const length = distance / scale
  const moving = metres < distance - 0.000001
  const span = moving ? length : turn.angle
  const progress = moving ? clamp(metres / distance) : turn.progress
  const count = moving
    ? max(4, Math.round((length * 2) / strideLength))
    : max(2, Math.ceil(abs(span) / 0.86) + 1)
  return sides.map((s, i) => {
    const { at, air } = contact(progress, count, i)
    const wave = sin(air * PI)
    const x = s * 0.09,
      z = s * (0.049 + 0.018 * sin(seed))
    if (moving) {
      const rest = 1 - ease(min(at, 1 - at) * count)
      return {
        x,
        yaw: 0,
        z: (at - progress) * span + z * rest,
        pitch: 0.219 * sin(TAU * air) * wave,
        rise: 0.081 * wave * wave,
      }
    }
    const yaw = (at - progress) * span
    return {
      x: x * cos(yaw) + z * sin(yaw),
      yaw,
      z: z * cos(yaw) - x * sin(yaw),
      pitch: 0,
      rise: 0.039 * wave * wave * min(1, abs(span) * 3),
    }
  })
}
// Network coordinates are always the point the guest can stand on.
// The cushion and all easing state belong to the viewer. A late join
// starts in the settled pose, including when a seat is far from its aisle.
const pieces = new Set(['tea', 'water', 'coffee', 'cake'])
const duration = { wave: 2.1, nod: 1.25, bow: 1.8, clap: 2, toast: 2.15, sip: 2.2, eat: 2.2 }
const gestureKeys = Object.keys(duration)
// Use the same timing as guest gestures and their sound effects.
function salutation(u, id, elapsed) {
  u.bow = id === 'bow' ? sin((PI * elapsed) / 1.8) ** 2 : 0
  u.nod =
    id === 'nod' ? sin((PI * elapsed) / 1.25) ** 2 * (0.18 - 0.154 * cos((elapsed / 1.25) * 6 * PI)) : 0
  u.wave = id === 'wave' ? ease(elapsed / 0.44) * ease((2.1 - elapsed) / 0.52) : 0
}

// Only a deliberate signal can start a reply. Pick once at the moment
// of the gesture so a later camera turn never prompts a second host.
function recipient(figures, me, heading, room, roomAt) {
  let chosen,
    score = Infinity
  for (const f of figures.values()) {
    if (f.visitor || (f.room ??= roomAt(f.g.position.x, f.g.position.z)) !== room) continue
    const x = me.x - f.g.position.x,
      z = me.z - f.g.position.z
    const d = hypot(x, z),
      angle = abs(wave(atan2(x, z) - heading))
    if (d < 0.68 || d > 3.55 || angle > 0.64) continue
    const rank = angle + 0.13 * d
    if (rank < score) {
      score = rank
      chosen = f
    }
  }
  return chosen
}

// Hold a visitor's gaze at conversational distance. Instead of swivelling
// the mask through the collar, plant one boot at a time as on the aisles.
function attend(f, bearing, looking, kind, seconds, cue) {
  const rotation = f.g.rotation
  f.home ??= rotation.y
  f.seen ??= seconds
  if (looking || kind) {
    f.met ??= seconds
    f.seen = seconds
  } else f.met = null
  if (!f.pivot && !f.answer) {
    const face = kind || (looking && seconds - f.met > 0.36)
    const target = face ? bearing : seconds - f.seen > 2.45 ? f.home : rotation.y
    const delta = wave(target - rotation.y)
    if (abs(delta) > (face ? 0.64 : 0.04)) {
      const angle = delta * (face ? 0.93 : 1)
      f.pivot = { initial: rotation.y, angle, progress: 0, at: seconds, span: 0.46 + 0.39 * abs(angle) }
    }
  }
  const turn = f.pivot
  if (kind && !f.answer) {
    const at = max(seconds + 0.42, turn ? turn.at + turn.span : 0)
    f.answer = { kind, at, sit: 0, hold: 0, clap: 0 }
  }
  if (turn) {
    turn.progress = ease((seconds - turn.at) / turn.span)
    rotation.y = turn.initial + turn.angle * turn.progress
    if (turn.progress === 1) f.pivot = null
  }
  const a = f.answer
  if (a) {
    const elapsed = seconds - a.at
    if (elapsed >= duration[a.kind] || (!a.begun && (!looking || elapsed > 0.38))) {
      f.answer = null
    } else if (elapsed >= 0) {
      if (!a.begun) cue?.(a.kind, f.g.position)
      a.begun = true
      a.waveClock = elapsed
      salutation(a, a.kind, elapsed)
    }
  }
  return turn ? { metres: 1, distance: 1, turn } : null
}

// The four jobs have different cues within each quarter-minute. Use wall
// time to start a job, then the local pose clock so pausing a tab cannot
// throw a hand across its arc. A signal or conversation takes precedence.
const workshopTime = { hand: 0.68, hour: 2.35 }
const shiftCues = [4, -2.65, 9, 6]
function residentDuty(f, seconds, now, looking, dialogue, seat) {
  if (dialogue || (f.answer?.begun && !f.answer.remembered)) {
    if (f.answer) f.answer.remembered = true
    f.recent = { at: now, left: false }
  }
  const busy = dialogue || f.pivot || f.answer || f.reply
  if (!busy && f.recent?.left && looking && now - f.recent.at > 4000) {
    if (f.duty) f.duty.stop ??= seconds
    else {
      f.recent = null
      f.duty = { at: seconds, salute: true }
    }
  }
  if (!f.duty && !busy && !f.hello && (!looking || f.inside || seconds - f.met > 1.5)) {
    const tick = now / 1000 - shiftCues[f.cut] - (f.seed > 4 ? 0.34 * f.seed : 0)
    const slot = Math.floor(tick / 15)
    if (seat !== null) {
      f.duty = { at: seconds, seat }
    } else if (tick - 15 * slot < 1.1 && slot !== f.shift) {
      f.shift = slot
      f.duty = { at: seconds, page: f.page || 0 }
    }
  }
  const d = f.duty
  if (!d) return
  const t = seconds - d.at
  if (busy) d.stop ??= seconds
  const fade = d.stop === undefined ? 1 : ease(1 - (seconds - d.stop) / 0.32)
  const span = d.seat !== undefined ? 2.1 : d.salute ? 2.58 : 6.1
  if (t >= span || !fade) {
    if (f.page) f.page = f.page < PI / 2 ? 0 : PI
    f.duty = null
    return
  }
  if (d.salute || d.seat !== undefined) {
    const weight = fade * ease(t / 0.61) * ease((span - t) / 0.69)
    if (!d.salute) d.focus = weight
    else d.reach = weight
    d.dip = 0.22 * weight * ease((t - 0.33) / 0.5) * ease((1.85 - t) / 0.61)
    return
  }
  // Grip points are relative to the prop's moving hinge, in metres.
  d.work = fade * ease(t / 0.85) * ease((span - t) / 1.15)
  d.reach = fade * ease((t - 0.65) / 0.84) * ease((4.28 - t) / 0.71)
  const progress = ease((t - 1.7) / 1.9)
  if (f.cut === 0) {
    // Count from the outside in, square the fan, spread the cards again.
    d.fan = sin(PI * progress)
    d.x = -0.134 + 0.047 * d.fan
    d.y = 0.038 + 0.034 * d.fan
    d.z = 0.023
  } else if (f.cut === 1) {
    // Roll the fingertip across the crown. Counter the arc at the
    // wrist to preserve the contact point and keep the dial visible.
    d.wind = 0.132 * sin(14 * t)
    d.x = 0.068
    d.y = 0.171 + 0.068 * d.wind
    d.z = 0.018
    if (f.room.id === 'arena') {
      // Compare the watch with the dial above the north gallery.
      d.focus = d.work * ease((t - 3.58) / 0.66)
      const p = f.g.position
      d.turn = wave(atan2(-p.x, -9.64 - p.z) - f.g.rotation.y)
    }
  } else if (f.cut === 2) {
    d.x = -0.146 + 0.048 * sin(PI * progress)
    d.y = 0.05
    d.z = 0.039
  } else {
    // Turn the page at its outside corner and leave it on that side.
    const bend = mix(d.page, PI - d.page, progress)
    d.x = 0.146 * cos(bend)
    d.y = 0.139 + 0.024 * sin(bend)
    d.z = 0.049 * abs(cos(bend)) - 0.09 * sin(bend)
    if (d.stop === undefined) f.page = bend
    else {
      d.from ??= f.page || 0
      f.page = mix(d.from < PI / 2 ? 0 : PI, d.from, fade)
    }
  }
}

function approachChair(travel, seat, walking, entering) {
  const standing = entering ? travel : walking
  const yaw = seat.yaw + PI
  const x = standing.x - seat.x,
    z = standing.z - seat.z
  const c = cos(yaw),
    s = sin(yaw)
  const across = x * c - z * s,
    behind = x * s + z * c
  if (behind > -0.14 || seat.kind === 'bed' || seat.kind === 'sofa') return
  // Curve round the nearer side of the chair back. Both handles
  // are defined in metres in its local frame, then carried to world.
  const side = across < 0 ? -1 : 1
  const handle = (dx, dz) => ({
    x: seat.x + side * dx * c + dz * s,
    z: seat.z + dz * c - side * dx * s,
  })
  const outer = handle(max(0.87, abs(across)), max(-0.61, behind))
  const inner = handle(1.03, 0.243)
  travel.first = entering ? outer : inner
  travel.second = entering ? inner : outer
}
function peerPosture(f, lookup, now, dt, reduced) {
  const { person: p, peer: u, g } = f
  const place = p.rest && lookup?.(p.rest)
  const seat = place && place.kind !== 'service' ? place : null
  if (seat?.id !== u.seat?.id) {
    const pivot = seat || u.seat
    const nearby = hypot(pivot.x - p.x, pivot.z - p.z) < 2.65
    u.travel =
      !reduced && u.ready && nearby && !(seat && u.seat)
        ? { at: now, from: u.sit, x: g.position.x, z: g.position.z, yaw: g.rotation.y }
        : null
    if (u.travel) approachChair(u.travel, pivot, p, !!seat)
    u.seat = seat
    if (seat) {
      u.height = (seat.height - dais(seat.x, seat.z)) / g.scale.y
      u.chair = !!seat.table
      u.edge = seat.kind === 'bed' || seat.kind === 'sofa'
      u.depth =
        (u.chair
          ? (seat.scale ?? 0.86) * 0.386
          : seat.kind === 'bed'
            ? 0.346
            : seat.kind === 'sofa'
              ? 0.305
              : 0.277) / g.scale.z
    }
    if (!u.travel) {
      g.position.x = (seat || p).x
      g.position.z = (seat || p).z
      g.rotation.y = (seat || p).yaw + PI
      u.sit = Number(!!seat)
    }
    f.strafe = f.power = 0
  }
  const target = seat || p
  u.step = 0
  if (u.travel) {
    const a = u.travel
    const t = reduced ? 1 : max(0, (now - a.at) / 1000)
    // Shift the weight over the seat before folding the knees. On the
    // way out push up first. Turn around the short arc across north.
    const along = seat ? ease(t / 0.574) : ease((t - 0.107) / 0.563)
    const fold = seat ? ease((t - 0.168) / 0.5) : ease(t / 0.53)
    u.step = reduced ? 0 : seat ? clamp(t / 0.574) : 1 - clamp((t - 0.107) / 0.563)
    if (a.first) {
      const r = 1 - along,
        a0 = r ** 3,
        a1 = 3 * r * r * along,
        a2 = 3 * r * along * along,
        a3 = along ** 3
      g.position.x = a0 * a.x + a1 * a.first.x + a2 * a.second.x + a3 * target.x
      g.position.z = a0 * a.z + a1 * a.first.z + a2 * a.second.z + a3 * target.z
    } else {
      g.position.x = mix(a.x, target.x, along)
      g.position.z = mix(a.z, target.z, along)
    }
    g.rotation.y = a.yaw + wave(target.yaw + PI - a.yaw) * along
    u.sit = mix(a.from, Number(!!seat), fold)
    if (along === 1 && fold === 1) u.travel = null
  } else if (seat) u.sit = 1
  const desired = seat ? clamp(wave(p.yaw - seat.yaw), -1.21, 1.21) : 0
  u.gaze = mix(
    u.gaze,
    desired,
    !u.ready || reduced || !seat || abs(u.gaze - desired) < 0.001 ? 1 : min(1, dt * 9),
  )
  // The server removes a finished drink from inventory immediately.
  // Keep that last cup attached to its owner through the actual swallow.
  const event = p.motion
  const age = event ? max(0, (now - event.at) / 1000) : Infinity
  const id = event && age < duration[event.id] ? event.id : ''
  const elapsed = reduced && id ? duration[id] * 0.46 : age
  const item = id === 'eat' || id === 'sip' ? event.item : p.holding
  const ware = pieces.has(item) ? item : null
  if (ware !== u.item) {
    u.handoff = u.ready && !reduced ? { at: now, from: u.hold } : null
    u.item = ware
  }
  if (u.handoff) {
    const a = reduced ? 1 : ease((now - u.handoff.at) / (ware ? 390 : 314))
    u.hold = mix(u.handoff.from, Number(!!ware), a)
    if (a === 1) u.handoff = null
  } else u.hold = Number(!!ware)
  // Another action can legally interrupt one already underway.
  // Carry the last visible pose into the first beat of its successor.
  if (reduced) u.release = null
  else if (
    u.gesture &&
    (id || now < u.until) &&
    (u.gesture !== id || u.stamp !== event?.at) &&
    gestureKeys.some((k) => u[k] > 0.018)
  ) {
    u.release = { at: now, waveClock: u.waveClock, clapClock: u.clapClock }
    for (const k of gestureKeys) u.release[k] = u[k]
  }
  u.gesture = id
  u.stamp = event?.at
  u.until = id ? event.at + 1000 * duration[id] : 0
  salutation(u, id, elapsed)
  u.clap = id === 'clap' ? ease(elapsed / 0.468) * ease((2 - elapsed) / 0.286) : 0
  u.toast = id === 'toast' ? ease(elapsed / 0.65) * ease((2.15 - elapsed) / 0.73) : 0
  const mouth = ware ? ease(elapsed / 0.72) * ease((2.2 - elapsed) / 0.73) : 0
  u.sip = id === 'sip' ? mouth : 0
  u.eat = id === 'eat' ? mouth : 0
  u.elapsed = id ? elapsed : 0
  u.waveClock = u.clapClock = u.elapsed
  if (u.release) {
    const old = u.release,
      a = ease((now - old.at) / 243)
    for (const k of gestureKeys) u[k] = mix(old[k], u[k], a)
    if (id !== 'wave') u.waveClock = old.waveClock
    if (id !== 'clap') u.clapClock = old.clapClock
    if (a === 1) u.release = null
  }
  u.ready = true
  // An activity token refreshes cached frames during an action. Idle
  // guests and a reduced-motion tableau cost no extra repaints.
  const changing = !reduced && (id || u.travel || u.handoff || u.release)
  f.activity = [
    f.style,
    seat?.id,
    ware,
    id,
    u.gaze.toFixed(3),
    changing ? Math.floor(now * 0.03) : '',
  ].join('/')
  return !!(seat || u.travel)
}

// Solve shoulder and elbow from a point inside the glove. All goals
// live in chest space, so they follow leaning, turning and the walk.
// Only network guests need this rig. Reuse its vectors on every frame.
function sleeves(T, m) {
  const v = () => new T.Vector3()
  const shoulder = v(),
    restElbow = v(),
    restWrist = v(),
    grip = v(),
    elbow = v(),
    wrist = v()
  const direction = v(),
    pole = v(),
    a = v(),
    b = v(),
    pointing = v()
  const inverse = new T.Matrix4(),
    local = new T.Matrix4()
  const orientation = new T.Quaternion(),
    rotation = new T.Quaternion(),
    swing = new T.Quaternion()
  const angle = new T.Euler()
  function reach(x, y, z, pitch, yaw, roll, amount) {
    if (!amount) return
    grip.lerp(pointing.set(x, y, z), amount)
    orientation.slerp(rotation.setFromEuler(angle.set(pitch, yaw, roll, 'ZYX')), amount)
  }
  function set(index, reference, to, q) {
    const matrix = m[index].makeRotationFromQuaternion(q)
    a.copy(reference).applyMatrix4(matrix)
    matrix.setPosition(a.subVectors(to, a)).premultiply(m[1])
  }
  function aim(index, start, end, from, to, roll = 0) {
    local.multiplyMatrices(inverse, m[index])
    rotation.setFromRotationMatrix(local)
    a.subVectors(end, start).normalize().applyQuaternion(rotation)
    b.subVectors(to, from).normalize()
    swing.setFromUnitVectors(a, b).multiply(rotation)
    if (roll) {
      // Roll along the bone without moving either end of it.
      b.subVectors(end, start).normalize()
      swing.multiply(rotation.setFromAxisAngle(b, roll))
    }
    set(index, start, from, swing)
    return swing
  }
  return (u, i, waveSide = 0) => {
    const s = sides[i]
    const held = i === 1 ? u.hold : 0
    const weight = u.reach || max(u.sit, held, i === waveSide ? u.wave : 0, u.clap)
    if (!weight) {
      if (i === 1 && u.item)
        m[15].identity().setPosition(grip.set(0.214, 0.706, 0.099).applyMatrix4(m[14]))
      return
    }
    shoulder.set(s * 0.213, 1.385, 0)
    restElbow.set(s * 0.256, 1.067, -0.018)
    restWrist.set(s * 0.252, 0.789, 0.091)
    inverse.copy(m[1]).invert()
    local.multiplyMatrices(inverse, m[13 + i])
    orientation.setFromRotationMatrix(local)
    grip.set(s * 0.214, 0.706, 0.099).applyMatrix4(local)
    // Slip the hands away from the chair back and rest them on the lap.
    reach(s * 0.116, 1.012, 0.236 + s * 0.023, -1.514, -s * 0.24, s * 1.374, u.sit)
    if (u.reach) {
      // The spare hand follows the implement, even while the carrying
      // arm moves. A recognition gesture lands on the lapel instead.
      if (u.salute) reach(s * 0.064, 1.296, 0.187, -2.68, -s * 0.79, s * 1.25, u.reach)
      else {
        const goal = pointing.set(u.x, u.y, u.z).applyMatrix4(m[15]).applyMatrix4(inverse)
        if (u.wind !== undefined) reach(goal.x, goal.y, goal.z, PI, 1.28, 1.41 + u.wind, u.reach)
        else reach(goal.x, goal.y, goal.z, -1.94, -s * 0.8, s * 1.12, u.reach)
      }
      // Pass above and outside the supporting glove on the way
      // to the prop. The salute keeps its short path to the lapel.
      const arc = sin(PI * u.reach)
      grip.z += 0.105 * arc * arc
      if (!u.salute) {
        grip.x += s * 0.15 * arc
        grip.y += 0.13 * arc
      }
    } else if (i === waveSide) {
      const t = u.waveClock,
        arc = sin(((t - 0.41) * TAU) / 0.699)
      reach(
        s * (0.424 + 0.079 * arc),
        1.707 + 0.032 * cos(t * 12),
        0.201,
        -2.81,
        s * 1.35,
        s * (0.458 * arc - 0.083),
        u.wave,
      )
      // Sweep the hand out past the shoulder, never through the mask.
      const carry = sin(PI * u.wave) ** 2
      grip.x += s * 0.142 * carry
      grip.z += 0.179 * carry
    } else if (held) {
      const cake = u.item === 'cake'
      reach(0.253, 1.113 + u.sit * 0.168, 0.33, -1.604, -0.21, cake ? 0.34 : 0, held)
      reach(0.233, 1.576, 0.436, -1.941, -0.23, 0, u.toast)
      reach(0.063, 1.549, 0.198, -2.014, -0.343, 0, u.sip)
      reach(0.064, 1.494, 0.182, -1.858, -0.276, 0.34, u.eat)
    }
    if (u.clap) {
      // Contact at .54, .92, 1.30 and 1.68 s. A guest carrying a
      // cup can tap it with the spare hand without dropping it.
      const t = u.clapClock,
        gap = 0.158 * sin((PI * (t - 0.54)) / 0.38) ** 2
      const x = u.item ? (i ? 0.135 : -0.005 - gap * 1.23) : s * (0.019 + gap)
      reach(
        x,
        1.306 + 0.014 * cos(15 * t),
        0.399 - 0.057 * gap,
        i && u.item ? -1.73 : -2.32,
        -s * 0.26,
        0,
        u.clap,
      )
    }
    // The gloved wrist sits just behind the grip. Keep the elbow to
    // the outside of the torso and preserve both bone lengths even at
    // full extension. Blend the pole from the ordinary walking elbow.
    a.set(-s * 0.038, -0.083, 0.008).applyQuaternion(orientation)
    wrist.subVectors(grip, a)
    direction.subVectors(wrist, shoulder)
    const d = clamp(direction.length(), 0.118, 0.616)
    direction.normalize()
    wrist.copy(shoulder).addScaledVector(direction, d)
    const upper = shoulder.distanceTo(restElbow),
      lower = restElbow.distanceTo(restWrist)
    const along = (upper * upper - lower * lower + d * d) / (2 * d)
    local.multiplyMatrices(inverse, m[11 + i])
    pole.copy(restElbow).applyMatrix4(local).sub(shoulder)
    pole.addScaledVector(direction, -direction.dot(pole)).normalize()
    b.set(s * 0.62, -1, -0.584)
    b.addScaledVector(direction, -direction.dot(b)).normalize()
    pole.lerp(b, weight).normalize()
    elbow
      .copy(shoulder)
      .addScaledVector(direction, along)
      .addScaledVector(pole, Math.sqrt(max(0, upper * upper - along * along)))
    aim(9 + i, shoulder, restElbow, shoulder, elbow)
    // Turn the sleeve with the forearm, then bring the index to the
    // winding button. Twisting only the hand pinches the wrist shut.
    const winding = u.wind !== undefined
    const forearm = aim(11 + i, restElbow, restWrist, elbow, wrist, winding ? 1.44 * u.reach : 0)
    if (winding)
      orientation.copy(forearm).slerp(rotation.setFromEuler(angle), ease((u.reach - 0.32) / 0.68))
    set(13 + i, restWrist, wrist, orientation)
    if (i === 1 && u.item) {
      grip.set(s * 0.214, 0.706, 0.099).applyMatrix4(m[13 + i])
      // Keep liquid level as the guest moves. Only tip at the mouth.
      m[15].makeRotationX(-0.692 * u.sip - 0.111 * u.eat).setPosition(grip)
    }
  }
}

function skeleton(T) {
  const m = Array.from({ length: 16 }, () => new T.Matrix4())
  const ang = new T.Euler(),
    q = new T.Matrix4()
  const vec = new T.Vector3()
  const packed = new Float32Array(m.length * 16)
  function pivot(index, parent, x, y, z, pitch, yaw, roll, dx = 0, dy = 0, dz = 0) {
    const a = m[index]
    a.makeRotationFromEuler(ang.set(pitch, yaw, roll, index >= 3 && index <= 6 ? 'ZXY' : 'YXZ'))
    vec.set(x, y, z).applyMatrix4(a)
    a.setPosition(x + dx - vec.x, y + dy - vec.y, z + dz - vec.z)
    if (parent >= 0) a.premultiply(m[parent])
  }
  let adjustSleeves
  function dress(f, t, metres, strength, attention, glance, moving, journey) {
    const { cut, seed, visitor, peer: u } = f
    const sit = u?.sit || 0
    const hipZ = u?.chair ? -0.019 * sit : 0
    const looking = u ? u.gaze * sit * (1 - u.sip - u.eat) : 0
    const tilt = u
      ? u.bow * (0.427 - 0.188 * sit) + 0.057 * sit + 0.143 * sin(PI * sit)
      : 0.34 * (f.answer?.bow || 0)
    const nod = u
      ? u.nod + 0.189 * u.bow - 0.11 * u.sip + 0.109 * u.eat + 0.019 * sin(23 * u.elapsed) * u.eat
      : (f.answer?.nod || 0) + tilt * 0.5
    f.footStrike = -1
    const stride = journey || (f.guest && strength > 0.07 && u && !u.seat && !u.travel && !u.sit)
    if (!stride || t - f.lastAt > 0.24) f.raised = 0
    f.lastAt = t
    const waveStep = journey
      ? PI *
        (0.5 +
          (journey.metres / journey.distance) *
            max(4, Math.round(((journey.distance / f.g.scale.z) * 2) / strideLength)))
      : (TAU * metres) / strideLength
    const gentle = sin(t * (1.47 + 0.035 * (seed % 7)) + seed * 0.76)
    const sweep = sin(t * 0.57 + seed * 2.16)
    const peruse = 0.5 + 0.5 * cos(0.706 * t + seed * 1.55)
    const d = f.duty
    const busy = d?.work || 0
    // The leaf swings back toward the reader at the top of the turn.
    // Open this elbow enough to keep the moving wrist below the mask.
    const extension = (cut === 3 ? 0.39 : cut === 1 ? 0.112 : 0) * busy
    const focus = d?.focus || 0
    if (focus) {
      glance = mix(glance, clamp(d.seat ?? d.turn, -1.14, 1.14), focus)
      attention = mix(attention, 1, focus)
    }
    const glanceDown = visitor ? 0 : mix(cut === 2 ? 0 : (1 - attention) * peruse, 1, busy)
    attention *= 1 - busy * (1 - focus)
    const greet = mix(f.hello, 0.93, f.reply) * (1 - (f.answer?.bow || 0))
    const feet = journey
      ? laneFeet(journey, seed, f.g.scale.z)
      : [footPath(metres, 0), footPath(metres, 1)]
    const inspect = journey?.inspect ?? 0
    const curious = inspect * (0.58 + 0.42 * sin(t * 1.5 + seed))
    const sway = sin(waveStep - 0.179) * 0.026 * strength
    const offset = sin(0.56 * t + 0.76 * seed) * 0.006 * (1 - strength)
    const slide = mix(0.014 * sin(seed * 1.37) + offset, sway, strength)
    let dip = -0.01
    for (let i = 0; i < 2; i++) {
      const s = sides[i],
        foot = feet[i]
      if (journey?.waiting) {
        // Lower the swinging foot without dragging the supporting boot.
        foot.pitch *= 1 - journey.waiting
        foot.rise *= 1 - journey.waiting
        if (journey.replant) {
          const step = clamp((2 * journey.replant - i - 0.09) / 0.82)
          foot.rise += 0.038 * sin(PI * step) ** 2
          foot.z = mix(foot.z, s * (0.049 + 0.018 * sin(seed)), ease(step))
        }
      }
      if (!journey) {
        foot.x = s * 0.09 + strength * f.strafe * foot.z * 0.3
        foot.z = mix(s * (0.049 + 0.018 * sin(seed)), foot.z * (1 - 0.825 * abs(f.strafe)), strength)
        foot.pitch *= strength
        foot.rise *= strength
        foot.yaw = 0
      }
      if (sit) {
        // Shorter dining chairs allow the heels to reach the floor.
        // On a high daybed both feet hang naturally over the edge.
        const drop = u.chair ? 0.135 : u.edge ? 0.029 : 0.186
        const lift = max(0, u.height + 0.091 - drop - shin - ankle)
        const slack = min(1, lift / 0.166)
        foot.x = mix(foot.x, s * 0.126, sit)
        foot.z = mix(foot.z, (u.chair ? 0.502 : u.edge ? 0.478 : 0.438) + s * 0.012, sit)
        foot.pitch = mix(foot.pitch, 0.245 * slack, sit)
        foot.rise = mix(foot.rise, lift, sit)
        foot.yaw += s * 0.079 * sit
      }
      if (u?.step) {
        // Two short weight transfers as the guest moves across the
        // edge. Reverse their order when rising from the cushion.
        const phase = clamp(u.step * 2 - i)
        const up = sin(PI * phase) ** 2,
          arc = sin(TAU * phase) * up
        foot.x += s * 0.056 * up
        foot.z += 0.071 * arc
        foot.rise += 0.058 * up
        foot.pitch += 0.146 * arc
      }
      if (stride) {
        if (foot.rise > 0.023) f.raised |= 1 << i
        if (foot.rise < 0.005 && f.raised & (1 << i)) {
          f.raised &= ~(1 << i)
          f.footStrike = i
        }
      }
      const dx = foot.x - s * 0.09 - slide
      dip = min(
        dip,
        foot.rise +
          Math.sqrt(max(0, (thigh + shin - 0.003) ** 2 - foot.z ** 2 - dx * dx)) -
          (thigh + shin),
      )
    }
    dip -= 0.003 * (1 + gentle)
    if (sit) dip = mix(dip, u.height + 0.091 - hipHeight, sit)
    const twist = 0.071 * strength * cos(waveStep - 0.13)
    const settle = 0.023 * (1 - strength) * sin(0.63 * t + 2 * seed)
    // Share a long glance between the spine and neck.
    const lean = 0.26 * focus * glance
    const shoulder = 0.12 * glance * attention + lean
    const bow = 0.028 * glanceDown + 0.094 * greet + 0.055 * f.reply + 0.034 * curious
    pivot(0, -1, 0, hipHeight, 0, 0, 0, 0, slide, dip, hipZ)
    pivot(
      1,
      0,
      0,
      0.946,
      0,
      0.032 + 0.025 * strength + 0.007 * gentle + bow + tilt,
      twist + settle + shoulder + 0.19 * looking,
      (0.016 * sin(seed) + offset) * (1 - strength) + 0.023 * strength * sin(waveStep),
      0,
      0.003 * gentle,
      0,
    )
    pivot(
      2,
      1,
      0,
      1.5,
      -0.01,
      0.036 +
        nod +
        (d?.dip || 0) +
        0.19 * glanceDown +
        0.226 * busy -
        (d?.seat !== undefined ? -0.09 : 0.94) * focus -
        0.097 * attention -
        0.028 * gentle +
        0.13 * greet +
        (f.deck
          ? 0.381
          : f.room?.id === 'sky'
            ? -0.463
            : f.room?.id === 'promenade' || f.room?.id === 'workshop'
              ? -0.25
              : 0.218) *
          curious,
      mix(0.151 * sweep + 0.043 * gentle + 0.062 * sin(seed), glance, attention) *
        (u ? 1 - 0.71 * sit - 0.29 * (u.sip + u.eat) : 1) -
        0.54 * twist +
        0.81 * looking -
        lean,
      0.039 * sin(0.78 * t + seed) + 0.037 * attention * sin(seed),
    )
    const hold = cut === 0 || cut === 2 ? 1 : 0
    for (let i = 0; i < 2; i++) {
      const s = sides[i],
        foot = feet[i]
      const footX = s * 0.09
      const dx = foot.x - footX - slide
      const down = thigh + shin + dip - foot.rise
      const roll = atan2(dx, down)
      const d = hypot(down, dx)
      const reach = hypot(d, foot.z - hipZ)
      const axis = atan2(foot.z - hipZ, d)
      const A =
        -axis - acos(clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1))
      const B =
        -axis + acos(clamp((shin * shin + reach * reach - thigh * thigh) / (2 * shin * reach), -1, 1))
      const shiftKnee = slide + thigh * cos(A) * sin(roll)
      pivot(3 + i, -1, footX, hipHeight, 0, A, 0, roll, slide, dip, hipZ)
      pivot(
        5 + i,
        -1,
        footX,
        knee,
        0,
        B,
        0,
        roll,
        shiftKnee,
        dip + thigh * (1 - cos(A) * cos(roll)),
        hipZ - thigh * sin(A),
      )
      pivot(
        7 + i,
        -1,
        footX,
        ankle,
        0,
        foot.pitch,
        s * 0.113 + foot.yaw,
        0,
        foot.x - footX,
        foot.rise,
        foot.z,
      )
      const sole = f.shadow.material.uniforms
      sole.sole.value.setComponent(i * 2, foot.x)
      sole.sole.value.setComponent(i * 2 + 1, foot.z + 0.04)
      sole.strength.value.setComponent(i, 0.72 - 0.45 * clamp(foot.rise / 0.1))

      // Characters don't all stand at attention. Keep spare fingers near
      // the belt, glance down at a book, or offer the fan to an arrival.
      const carrying = !visitor && i === hold
      const swing = cos(waveStep - 0.124) * 0.253 * strength
      const gesture = visitor ? 0 : 1
      const relaxed = 0.5 + 0.5 * sin(t * 0.41 + seed * 0.814)
      const examine = curious * (i === hold ? 1 : 0.12)
      const elbow = carrying
        ? [-1.23, -1.34, -0.97, -1.29][cut] -
          0.23 * glanceDown -
          0.094 * greet -
          0.084 * busy +
          extension
        : -0.106 -
          0.104 * relaxed -
          0.078 * gesture -
          (cut === 2 ? 0.268 : 0) -
          0.053 * strength -
          0.48 * f.reply -
          0.57 * examine
      const forearmTurn = carrying
        ? -0.455 - 0.28 * glanceDown + 0.18 * greet + 0.207 * busy
        : -0.134 * relaxed - 0.35 * f.reply - 0.47 * examine
      const back = visitor && moving ? 0.027 : 0
      pivot(
        9 + i,
        1,
        s * 0.213,
        1.385,
        0,
        (carrying
          ? -0.147 - 0.265 * greet - 0.065 * glanceDown - 0.284 * busy
          : back + 0.022 * sweep - 0.081 * gesture) +
          s * swing,
        s * (carrying ? -0.14 : -0.042),
        s * ((carrying ? -0.115 : 0) + 0.028 * sweep + 0.04 * strength),
      )
      pivot(11 + i, 9 + i, s * 0.256, 1.067, -0.018, elbow, s * forearmTurn, 0)
      pivot(
        13 + i,
        11 + i,
        s * 0.252,
        0.789,
        0.091,
        carrying ? -0.147 : 0.071,
        s * 0.019,
        s * (carrying ? -0.127 : -0.036),
      )
      if (u) (adjustSleeves ??= sleeves(T, m))(u, i)
      else if (!carrying && f.answer?.wave) (adjustSleeves ??= sleeves(T, m))(f.answer, i, i)
      if (carrying) {
        // Hold the implement by a point inside the curl of the glove.
        // A separate orientation preserves the hinge at the wrist.
        const a = m[13 + i]
        vec.set(s * 0.214, 0.706, 0.099).applyMatrix4(a)
        if (!f.grasp) {
          q.copy(a).setPosition(0, 0, 0).invert()
          const forward = [-0.11, -0.052, -0.207, -0.39][cut]
          f.grasp = q
            .clone()
            .multiply(m[15].makeRotationFromEuler(ang.set(forward, -s * 0.2, s * 0.13, 'YXZ')))
        }
        m[15].copy(a).multiply(f.grasp).setPosition(vec)
        // Counter-rotate as the elbow folds. Without this, the far
        // corner of the page swings back through the reader's coat.
        if (busy) m[15].multiply(q.makeRotationX(0.737 * busy - extension))
      }
    }
    if (d?.reach && !f.answer?.wave) (adjustSleeves ??= sleeves(T, m))(d, 1 - hold)
    for (let i = 0; i < m.length; i++) m[i].toArray(packed, 16 * i)
    const uniforms = f.body.material.uniforms
    uniforms.stride.value = sin(waveStep) * strength
    if (u) {
      uniforms.seat.value.set(sit, u.height, u.depth || 0, u.edge ? 0.055 : 0.107)
      f.shadow.position.y = sit > 0.65 ? u.height + 0.014 : 0.016
      f.shadow.material.uniforms.transfer.value =
        sit > 0.65 ? ease((sit - 0.65) / 0.35) : -ease((0.65 - sit) / 0.41)
      f.headHeight = vec.set(0, 1.762, 0).applyMatrix4(m[2]).y * f.g.scale.y
    }
    if (!visitor) {
      const dial = cut === 1 ? f.dial || workshopTime : null
      const clock = f.wall ?? t
      const second = Math.floor(clock)
      const spread = 0.052 + 0.039 * gentle - 0.126 * attention - 0.022 * greet
      uniforms.motion.value.set(
        dial ? dial.hand : mix(spread, -0.09 + 0.27 * (d?.fan || 0), busy),
        (-TAU * ((second % 60) + ease((clock - second) / 0.101))) / 60,
        dial ? dial.hour : f.page || 0,
        sides[1 - hold] * (f.answer?.wave || 0),
      )
    } else uniforms.motion.value.w = -(u?.wave || 0)
    uniforms.sway.value = 0.05 + 0.068 * sweep + (0.29 + 0.366 * cos(waveStep)) * strength
    return m
  }
  return { dress, packed }
}

// The lanes end at an object of interest, with a pause before each
// change of direction. Heights are resolved against the same floor as
// the player. Lane endpoints are kept clear of the chairs and residents.
// [start, end, speed, pause, phase, look at start, look at end, raised deck]
export const strolls = [
  [1.34, 78.84, 1.34, 66.1, 0.939, 3.94, 0.26, 5.85, 71.4, 0, 60],
  [-1.09, 65.28, -1.09, 55.91, 1.054, 5.32, 0.31, -5.85, 71.4, -2.52, 54.69],
  [-9.31, 75.82, -9.31, 64.23, 1.132, 4.05, 0.71, -5.85, 71.4, 0, 60],
  [9.31, 72.61, 9.31, 78.65, 0.987, 6.12, 0.85, 5.85, 71.4, 0, 60],
  [-6.89, 46.45, 1.31, 46.45, 1.062, 5.68, 0.712, -5.5, 42.5, 0, 38],
  [2.37, 41.91, 2.37, 52.56, 0.953, 5.04, 0.14, 0, 38, 5.5, 53.5],
  [-26.04, 42.04, -26.04, 54.26, 1.085, 2.81, 0.34, -29.5, 42.5, -29.5, 53.5],
  [22.14, 54.28, 22.14, 41.26, 1.07, 3.37, 0.537, 18.5, 53.5, 18.5, 42.5],
  [-29.9, -1.01, -21.2, -1.01, 0.89, 7.42, 0.712, -29.5, -5.5, -22, -4],
  [-30.3, 23.08, -18.6, 23.08, 0.941, 3.71, 0.12, -29.5, 18.5, -18.5, 18.5],
  [2.995, 20.32, 2.995, 29.65, 0.953, 6.05, 0.263, 5.5, 18.5, 5.5, 29.5],
  [20.04, -0.38, 26.68, -0.38, 0.821, 6.61, 0.89, 18, -6, 26, 4],
  [46.86, 6.54, 46.86, -6.57, 0.89, 7.1, 0.21, 43, 1, 43, 1],
  [44.7, 21.59, 51.66, 21.59, 1.17, 4.21, 0.36, 43, 25, 53, 25],
  [-30.2, -23.19, -18.14, -23.19, 0.926, 4.81, 0.043, -29.5, -18.5, -18.5, -18.5],
  [-7.96, -23.89, 1.56, -23.89, 0.89, 5.08, 0.42, -5.5, -29.5, 3, -31],
  [42.52, -22.67, 54.66, -22.67, 0.862, 5.46, 0.492, 42.5, -18.5, 53.5, -18.5],
  [18.25, 24, 29.75, 24, 0.895, 6.74, 0.21, 18.5, 29.5, 29.5, 18.5],
  [-30.15, -48, -17.85, -48, 1.126, 4.71, 0.52, -30.5, -57, -17.5, -57],
  [41.7, -48, 54.3, -48, 0.862, 7.84, 0.804, 48, -48, 48, -48],
  [20.04, -18.35, 27.96, -18.35, 0.848, 7.76, 0.716, 24, -24, 24, -24],
  [-3.2, -7.5, 3.2, -7.5, 1.064, 6.15, 0.294, -7, -4, 7, -4],
  // The arena has a 380 mm gallery slab centred at 5.52 m. The oak
  // viewing deck in the Orangery is 190 mm deep, centred at 4.28 m.
  [-7.89, -10.08, -3.87, -10.08, 0.765, 6.82, 0.38, -7, -4, 0, 0, 5.71],
  [10.08, 2.03, 10.08, 7.63, 0.894, 5.87, 0.143, 7, -4, 0, 0, 5.71],
  [-8.39, 54.04, -8.39, 41.89, 0.927, 4.94, 0.738, -5.5, 53.5, 0, 38, 4.375],
]

// A smooth half-second acceleration and deceleration avoids the gliding
// stop at the edge of an aisle. Preserve the direction across phase wraps.
export function patrol(lane, seconds) {
  const [x0, z0, x1, z1, speed, wait, offset, leftX, leftZ, rightX, rightZ] = lane
  const dx = x1 - x0,
    dz = z1 - z0,
    d = hypot(dx, dz),
    yaw = atan2(dx, dz)
  const ramp = 0.534,
    journey = d / speed + ramp,
    total = journey + wait
  const phase = ((((seconds / (total * 2) + offset) % 1) + 1) % 1) * total * 2
  const back = phase >= total,
    t = phase % total
  const w = min(t, journey)
  const travelled =
    speed *
    (w < ramp
      ? (w * w) / (2 * ramp)
      : w > journey - ramp
        ? journey - ramp - (journey - w) ** 2 / (2 * ramp)
        : w - 0.5 * ramp)
  const amount = back ? 1 - travelled / d : travelled / d
  const base = yaw + (back ? PI : 0)
  const look = back ? atan2(leftX - x0, leftZ - z0) : atan2(rightX - x1, rightZ - z1)
  const delta = wave(look - base)
  const pause = t - journey
  const a = ease(pause / min(0.85, 0.3 * wait))
  const b = ease(1 - (wait - pause) / min(1.41, 0.47 * wait))
  const strength = ease(min(w, journey - w) / ramp)
  return {
    x: x0 + dx * amount,
    z: z0 + dz * amount,
    yaw: base + a * delta + b * (Math.sign(delta || 1) * PI - delta),
    metres: travelled,
    // The other direction passes the same point with the same speed.
    reverseAt: seconds + (back ? -total : total) + journey - 2 * t,
    distance: d,
    strength,
    inspect: a * (1 - b) * ease(pause / 0.61) * ease((wait - pause) / 0.94),
    turn:
      b > 0
        ? { angle: Math.sign(delta || 1) * PI - delta, progress: b }
        : { angle: delta, progress: a },
  }
}

// A blocked visitor can return to the other end of this same clear
// aisle. Gather the feet, use the normal planted turn, then step out on
// the mirrored leg. Never move a guest or cross furniture to go around.
function returnAlongAisle(f, seconds) {
  const turn = f.returning
  const age = seconds - turn.at
  const gather = 0.54,
    pivot = 1.58
  const leaving = age >= gather + pivot
  const pose = patrol(f.lane, leaving ? turn.to : turn.from)
  pose.strength = 0
  if (leaving || age < gather) {
    pose.waiting = 1
    pose.replant = leaving ? clamp(1 - (age - gather - pivot) / gather) : 1
    pose.bearing = turn.bearing * (1 - ease(age / gather))
    if (leaving && !pose.replant) {
      f.delay = seconds - turn.to
      f.returning = null
      f.bearing = f.settledFeet = 0
      f.waiting = 1
      f.blocked = 0
    }
  } else {
    const progress = ease((age - gather) / pivot)
    pose.yaw += progress * turn.angle
    pose.metres = pose.distance
    pose.turn = { angle: turn.angle, progress }
  }
  return pose
}

// A walker gives the aisle to the nearest person in their path. Use the
// previous frame's rendered positions, including the actual cushion when
// seated. No dependency on roster order or saved standing coordinates.
function approach(f, traffic, seconds, reduced) {
  if (reduced) return patrol(f.lane, 0)
  const elapsed = clamp(seconds - f.sampled, 0, 0.16)
  f.sampled = seconds
  if (f.returning) return returnAlongAisle(f, seconds)
  let pose = patrol(f.lane, seconds - f.delay)
  if (!f.inHouse || f.deck) return pose
  const c = cos(pose.yaw),
    s = sin(pose.yaw)
  let pressure = 0,
    nearest = Infinity,
    side = 0,
    bearing = 0,
    canTurn = true
  if (pose.strength)
    for (let i = 0; i < traffic.length; i += 2) {
      const dx = traffic[i] - pose.x,
        dz = traffic[i + 1] - pose.z
      if (abs(dx) > 2.2 || abs(dz) > 2.2) continue
      const ahead = dx * s + dz * c,
        across = dx * c - dz * s
      if (ahead <= 0 && ahead > -1.75 && abs(across) < 0.68) canTurn = false
      if (ahead <= 0.05 || ahead >= 1.95 || abs(across) >= 0.88) continue
      const pause =
        ease((ahead - 0.05) / 0.27) *
        (1 - ease((ahead - 1.16) / 0.79)) *
        (1 - ease((abs(across) - 0.59) / 0.29))
      const range = dx * dx + dz * dz
      const closer = range < nearest || (range === nearest && across < side)
      if (pause > pressure || (pause === pressure && closer)) {
        pressure = pause
        nearest = range
        side = across
        bearing = atan2(across, ahead)
      }
    }
  const settle = 1 - Math.exp(-elapsed * 6.4)
  f.waiting = mix(f.waiting, pressure > 0.977 ? 1 : pressure, settle)
  if (pressure) f.bearing = mix(f.bearing, bearing, settle)
  if (f.waiting < 0.001) f.waiting = f.bearing = 0
  if (f.waiting > 0.999) f.waiting = 1
  // Once fully stopped, close a long stride one boot at a time. Step
  // back into the parked gait before advancing the route clock again.
  if (f.waiting === 1) f.settledFeet = min(1, f.settledFeet + elapsed / 0.49)
  else if (f.settledFeet) {
    f.settledFeet = max(0, f.settledFeet - elapsed / 0.24)
    if (f.settledFeet) f.waiting = 1
  }
  if (f.waiting && elapsed) {
    f.delay += elapsed * f.waiting
    pose = patrol(f.lane, seconds - f.delay)
  }
  f.blocked = f.waiting === 1 && pressure > 0.977 ? f.blocked + elapsed : 0
  if (canTurn && f.blocked >= 8 + 2 * (f.seed % 1) && pose.strength) {
    f.returning = {
      at: seconds,
      from: seconds - f.delay,
      to: pose.reverseAt,
      angle: f.bearing > 0 ? -PI : PI,
      bearing: f.bearing,
    }
  }
  pose.waiting = f.waiting
  pose.replant = f.settledFeet
  pose.bearing = f.bearing
  pose.strength *= 1 - f.waiting
  return pose
}

const coolRooms = new Set(['prison', 'death', 'tunnel', 'exile', 'sky', 'horology'])
// The dais has three little steps. The default world floor elsewhere
// lies at zero except for the descending stair and its lower rooms.
function dais(x, z) {
  const d = hypot(x, z)
  return d > 4.12 ? 0 : d > 3.93 ? 0.064 : d > 3.87 ? 0.087 : 0.1
}
// In a crowd the footprints all blend the same ink, so their ordering
// makes no visual difference. Supply the contact parameters per instance.
// A seat still receives its own height and hand-off to the floor.
function crowdShadows(T, cast, plane) {
  let batch
  const transform = new T.Matrix4()
  function dispose() {
    if (!batch) return
    cast.remove(batch)
    batch.geometry.dispose()
    batch.material.dispose()
    batch.dispose()
    batch = null
  }
  function update(visible) {
    const size = visible.length
    const group = size >= (batch ? 6 : 10)
    for (const guest of visible) guest.shadow.visible = !group
    if (!group) {
      dispose()
      return
    }
    if (!batch || size > batch.instanceMatrix.count) {
      dispose()
      const capacity = 2 ** Math.ceil(Math.log2(size))
      const geometry = plane.clone()
      for (const [id, n] of [
        ['feet', 4],
        ['pressure', 3],
        ['lightAngle', 3],
      ]) {
        const field = new T.InstancedBufferAttribute(new Float32Array(capacity * n), n)
        geometry.setAttribute(id, field.setUsage(T.DynamicDrawUsage))
      }
      const material = new T.ShaderMaterial({
        defines: { CROWD: 1 },
        vertexShader: contactVertex,
        fragmentShader: contactFragment,
        transparent: true,
        depthWrite: false,
      })
      batch = new T.InstancedMesh(geometry, material, capacity)
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      batch.frustumCulled = false
      cast.add(batch)
    }
    const { feet, pressure, lightAngle } = batch.geometry.attributes
    for (let i = 0; i < size; i++) {
      const { g, shadow } = visible[i]
      g.updateMatrix()
      shadow.updateMatrix()
      batch.setMatrixAt(i, transform.multiplyMatrices(g.matrix, shadow.matrix))
      const { sole, strength, transfer, projection } = shadow.material.uniforms
      sole.value.toArray(feet.array, i * 4)
      pressure.setXYZ(i, strength.value.x, strength.value.y, transfer.value)
      projection.value.toArray(lightAngle.array, i * 3)
    }
    batch.count = size
    for (const field of [batch.instanceMatrix, feet, pressure, lightAngle]) field.needsUpdate = true
  }
  return { update, dispose }
}

export function createCompany(
  T,
  kit,
  scans,
  sunlight,
  cast,
  figures,
  level,
  roomAt,
  placeById,
  visitorStep,
  probe,
  probeDirection,
  residentCue,
  houseTime,
) {
  const hosts = new Set()
  const crockery = new Map()
  const sampleRGB = probe ? new Float32Array(3) : null
  function refresh(f) {
    const { item } = f.peer
    if (item === f.carrying) return
    if (f.ware) f.g.remove(f.ware)
    f.carrying = item
    f.ware = null
    if (item) {
      if (!crockery.has(item)) crockery.set(item, serviceWare(T, item))
      f.ware = new T.Mesh(crockery.get(item), f.body.material)
      f.g.add(f.ware)
    }
  }
  const gallery = new Map(),
    garments = new Map(),
    baked = new Map()
  function light(buffer) {
    if (!buffer || buffer.byteLength < 4) return false
    const data = new DataView(buffer)
    if (data.getUint32(0) !== 0x56434131) return false
    const parsed = []
    let offset = 4
    for (let i = 0; i < 16; i++) {
      if (offset + 8 > buffer.byteLength) return false
      const signature = data.getUint32(offset, true),
        count = data.getUint32(offset + 4, true)
      if (offset + 8 + Math.ceil(count * 0.5) > buffer.byteLength) return false
      const bytes = new Uint8Array(buffer, offset + 8, Math.ceil(count * 0.5))
      parsed.push({ signature, count, bytes })
      offset += 8 + bytes.length
    }
    for (const [key, entry] of parsed.entries()) {
      baked.set(key, entry)
      if (garments.has(key)) shadeSuit(garments.get(key), entry)
    }
    return true
  }
  const shadowPlane = new T.PlaneGeometry(2.82, 2.82)
  const shadows = crowdShadows(T, cast, shadowPlane)
  const visible = []
  const traffic = []
  let guests = 0
  function suit(cut, near, visitor, far = false) {
    const key = cut + 4 * Number(near) + 8 * Number(visitor)
    if (!garments.has(key)) {
      const g = tailor(T, kit, cut, near, visitor, visitor && !near ? gallery : null)
      shadeSuit(g, baked.get(key))
      garments.set(key, g)
    }
    return far ? gallery.get(cut) : garments.get(key)
  }
  // Compile the nearest unused suit during an idle slot. Keep the small
  // silhouette mesh while the player is farther than five metres away.
  let waiting = false
  function warm(f) {
    const key = f.cut + 4 + 8 * Number(f.visitor)
    if (waiting || garments.has(key) || !globalThis.requestIdleCallback) return
    waiting = true
    requestIdleCallback((deadline) => {
      waiting = false
      if (f.g.visible && deadline.timeRemaining() > 7) suit(f.cut, true, f.visitor)
    })
  }
  function actor(id, index, person, lane) {
    const visitor = Boolean(lane || person),
      inHouse = strolls.includes(lane)
    const pattern = designs[index % designs.length]
    // A local practice opponent keeps the named resident's silhouette
    // and colours but uses the guest's empty gloves and seated rig.
    const partner = Number.isInteger(person?.residentIndex) && designs[person.residentIndex]
    const style =
      person && !partner
        ? Number.isInteger(person.color) && outfits[person.color]
          ? person.color
          : index % outfits.length
        : null
    const design =
      partner ||
      (person
        ? outfits[style]
        : inHouse
          ? [pattern[0], ...visitorDyes[index % visitorDyes.length], pattern[5], pattern[6]]
          : pattern)
    const [cut, , , , , tall, broad] = design
    const g = new T.Group()
    const bone = skeleton(T)
    const uniforms = {
      joints: { value: bone.packed },
      palette: { value: pigments(T, design, visitor && !partner) },
      stride: { value: 0 },
      sway: { value: 0 },
      seat: { value: new T.Vector4() },
      tailoring: { value: new T.Vector3(...tailoring[style ?? 0]) },
      motion: { value: new T.Vector4(0, 0, 0, 0) },
      daylight: { value: 0 },
      chill: { value: 0 },
      houseLight: { value: new T.Vector3(1, 1, 1) },
      houseDirection: { value: new T.Vector3() },
      ornate: { value: 0 },
      nap: scans.velvetNR,
      sunlight,
    }
    const mat = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: T.DoubleSide })
    const body = new T.Mesh(suit(cut, false, visitor), mat)
    const shadow = new T.Mesh(
      shadowPlane,
      new T.ShaderMaterial({
        vertexShader: contactVertex,
        fragmentShader: contactFragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          sole: { value: new T.Vector4() },
          strength: { value: new T.Vector2() },
          projection: { value: new T.Vector3() },
          transfer: { value: -1 },
        },
      }),
    )
    shadow.rotation.x = -PI / 2
    shadow.position.y = 0.016
    g.add(body, shadow)
    g.scale.set(broad, tall, broad)
    g.visible = false
    const guest = style !== null && id !== 'self-portrait'
    if (guest) guests++
    // Two guests in the same suit need different idle rhythms. Seed
    // network figures from their stable identity, independent of dye.
    let phase = index + 0.17 * cut
    if (guest && person.id) {
      let hash = 2166136261
      for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
      phase = ((hash >>> 0) / 0x100000000) * 13
    }
    const f = {
      guest,
      far: false,
      g,
      body,
      bone,
      shadow,
      person,
      style,
      cut,
      visitor,
      seed: phase,
      lane,
      near: false,
      hello: 0,
      reply: 0,
      attention: 0,
      lastApproach: -20,
      lastReply: -20,
      inside: false,
      steps: 0,
      power: 0,
      strafe: 0,
    }
    // Bind implements before the first frame, independent of camera time.
    bone.dress(f, 0, 0, 0, 0, 0, false, null)
    if (lane) {
      f.inHouse = inHouse
      f.room = roomAt(lane[0], lane[1])
      f.deck = lane[11] || 0
      f.delay = f.waiting = f.sampled = f.bearing = f.blocked = f.settledFeet = 0
    }
    if (person) {
      f.peer = { sit: 0, height: 0, gaze: 0, hold: 0, item: null }
      f.activity = ''
      g.position.set(person.x, level(person.x, person.z), person.z)
      g.rotation.y = person.yaw + PI
    }
    if (!visitor) hosts.add(f)
    cast.add(g)
    figures.set(id, f)
    return g
  }
  function remove(id, f) {
    if (f.guest && --guests === 0) shadows.dispose()
    cast.remove(f.g)
    f.body.material.dispose()
    f.shadow.material.dispose()
    hosts.delete(f)
    figures.delete(id)
  }
  // Only newly occupied chairs are of interest. An arriving roster of
  // already seated people never makes the hosts turn together.
  let farewell,
    arrival,
    lastRest,
    lastSeat = -Infinity
  function noticeChair(seat, seconds) {
    let nearest,
      angle,
      best = 4.6
    for (const f of hosts) {
      if (f.room?.id !== seat.room || f.duty || f.answer || f.pivot || f.hello) continue
      const x = seat.x - f.g.position.x,
        z = seat.z - f.g.position.z
      const a = wave(atan2(x, z) - f.g.rotation.y),
        d = hypot(x, z)
      if (abs(a) < 1.45 && d < best) {
        nearest = f
        angle = a
        best = d
      }
    }
    if (nearest) {
      arrival = { host: nearest, angle }
      lastSeat = seconds
    }
  }
  function greet(id) {
    const resident = figures.get(id)
    if (resident && !resident.visitor) farewell = resident
  }
  let lastSignal,
    lastAnswer = -10
  function animate(
    me,
    current,
    dt,
    seconds,
    reduced,
    budget,
    free = true,
    now = Date.now(),
    motion,
    heading,
  ) {
    let host
    // The player's chair uses the same seat registry as remote guests.
    if (free && !reduced && me.table && lastRest === null && seconds - lastSeat > 3.5)
      noticeChair(me, seconds)
    lastRest = me.table ? me.id : null
    const seated = arrival
    arrival = null
    if (motion && motion.at !== lastSignal) {
      lastSignal = motion.at
      if (
        free &&
        !reduced &&
        Number.isFinite(heading) &&
        abs(now - motion.at) < 1250 &&
        seconds - lastAnswer > 2.6 &&
        ['wave', 'bow', 'nod', 'toast'].includes(motion.id)
      ) {
        host = recipient(figures, me, heading, current, roomAt)
        if (host) lastAnswer = seconds
      }
    }
    // Menus pause drawing. Play a nod once the room is visible again.
    const respond = free && !reduced ? farewell : null
    if (free || reduced) farewell = undefined
    traffic.length = 0
    if (!reduced) {
      traffic.push(me.x, me.z)
      for (const f of visible) if (f.g.parent) traffic.push(f.g.position.x, f.g.position.z)
    }
    visible.length = 0
    let closestStep = 5,
      heelX,
      heelZ
    for (const f of figures.values()) {
      const { g, body, bone, shadow, person: p, lane } = f
      let travelled = 0,
        power = 0,
        journey = null,
        room
      if (p) {
        if (f.style !== null && p.color !== f.style && Number.isInteger(p.color) && outfits[p.color]) {
          f.style = p.color
          f.cut = outfits[p.color][0]
          body.geometry = suit(f.cut, f.near, true, f.far)
          body.material.uniforms.palette.value = pigments(T, outfits[p.color], true)
          body.material.uniforms.tailoring.value.fromArray(tailoring[p.color])
        }
        const previous = f.peer.seat
        const anchored = peerPosture(f, placeById, now, dt, reduced)
        if (
          f.peer.travel &&
          !previous &&
          free &&
          f.guest &&
          f.peer.seat?.room === current.id &&
          seconds - lastSeat > 3.5
        )
          noticeChair(f.peer.seat, seconds)
        if (!anchored) {
          const dx = p.x - g.position.x,
            dz = p.z - g.position.z
          const d = hypot(dx, dz),
            factor = d > 2.8 || d < 0.001 ? 1 : min(1, dt * 12)
          g.position.x += dx * factor
          g.position.z += dz * factor
          const heading = wave(p.yaw + PI - g.rotation.y)
          g.rotation.y += heading * (reduced || d > 2.8 || abs(heading) < 0.002 ? 1 : min(1, dt * 16))
          const moved = d * factor
          if (!reduced) {
            const direction = wave(atan2(dx, dz) - g.rotation.y)
            if (d > 2.8) {
              f.power = f.strafe = f.raised = 0
            } else if (moved > 0.0005) {
              f.strafe = mix(f.strafe, sin(direction), min(1, dt * 8))
              f.steps += min(moved, 1.91 * dt) * (cos(direction) < -0.25 ? -1 : 1)
            }
            f.power = mix(f.power, d > 2.8 ? 0 : clamp(moved / max(0.001, dt * 0.94)), min(1, dt * 11))
            if (f.power < 0.003) f.power = 0
            travelled = f.steps
            power = f.power
          }
        }
        g.position.y = level(g.position.x, g.position.z) + dais(g.position.x, g.position.z)
        room = roomAt(g.position.x, g.position.z)
      } else if (lane) {
        // No work for a procession in an unloaded room. The absolute
        // timetable keeps feet and route synchronized on return.
        if (abs(me.x - f.room.x) > 40 || abs(me.z - f.room.z) > 40) {
          g.visible = false
          continue
        }
        const pose = approach(f, traffic, seconds, reduced)
        g.position.set(pose.x, level(pose.x, pose.z) + f.deck, pose.z)
        g.rotation.y = pose.yaw
        if (!reduced) {
          travelled = pose.metres
          power = pose.strength
          journey = pose
        }
        room = f.room = roomAt(pose.x, pose.z)
      } else room = f.room ??= roomAt(g.position.x, g.position.z)
      const dx = me.x - g.position.x,
        dz = me.z - g.position.z
      const d = f.deck ? hypot(dx, dz, f.deck) : hypot(dx, dz)
      g.visible = !!room && d < 26 && d > 0.63
      if (g.visible && current !== room) {
        // Test the actual portal instead of popping a passer-by into view
        // as soon as the camera crosses the room's centre line.
        const x = room.u - current.u,
          z = room.v - current.v
        const open =
          (current.id === 'promenade' && room.id === 'orangery') ||
          (current.id === 'orangery' && room.id === 'promenade')
        if (!open && abs(x) + abs(z) === 1) {
          const t = x ? (me.x - current.x - 12 * x) / dx : (me.z - current.z - 12 * z) / dz
          const side = x ? me.z - dz * t - current.z : me.x - dx * t - current.x
          g.visible = abs(side) < 3.1
        } else if (!open) g.visible = false
      }
      if (!f.visitor) {
        if (f.duty && (reduced || current !== room || !g.visible)) {
          f.duty = null
          if (f.page) f.page = f.page < PI / 2 ? 0 : PI
        }
        if (f.recent) {
          if (reduced || now - f.recent.at > 120000 || now < f.recent.at) f.recent = null
          else if (d > 4.4 || current !== room) f.recent.left = true
        }
      }
      if (!g.visible) {
        f.heardAt = -Infinity
        continue
      }
      if (p) refresh(f)
      if (f.guest) visible.push(f)
      const canGreet = !f.visitor && current === room && !reduced
      const bearing = atan2(dx, dz)
      if (canGreet && free) {
        const looking = Number.isFinite(heading) && d < 3.69 && abs(wave(bearing - heading)) < 0.81
        const kind = host === f ? (motion.id === 'toast' ? 'nod' : motion.id) : null
        journey = attend(f, bearing, looking, kind, seconds, residentCue)
        if (f.duty || (d < 6 && Number.isFinite(heading)))
          residentDuty(
            f,
            seconds,
            now,
            looking,
            respond === f && d <= 4.35,
            seated?.host === f ? seated.angle : null,
          )
      } else if (!f.visitor && (reduced || current !== room)) {
        f.pivot = f.answer = f.met = null
        if (f.home !== undefined) g.rotation.y = f.home
      }
      const angle = wave(bearing - g.rotation.y)
      if (respond === f && canGreet && d <= 4.35) f.lastReply = seconds
      if (canGreet) {
        const interested = (1 - ease((d - 2.33) / 1.9)) * (1 - ease((abs(angle) - 1.24) / 0.96))
        f.attention = mix(f.attention, interested, min(1, dt * 4.9))
        const inside = d < 2.84 && abs(angle) < 1.29 && !f.pivot
        if (inside && !f.inside && seconds - f.lastApproach > 9) f.lastApproach = seconds
        f.inside = inside
        const phase = seconds - f.lastApproach
        f.hello = ease(phase / 0.61) * (1 - ease((phase - 0.94) / 0.81))
        const reply = seconds - f.lastReply
        f.reply = ease(reply / 0.41) * (1 - ease((reply - 0.61) / 0.67))
      } else {
        f.reply = f.hello = 0
        f.attention = 0.71 * (journey?.waiting || 0)
      }
      const near = !f.deck && d < (f.near ? 5.74 : 5.16) && (!budget || d < 3.5)
      if (!near && d < 10 && !f.deck && !budget) warm(f)
      const far = f.guest && guests >= 10 && d > (f.far ? 9.2 : 10.2)
      if (f.near !== near || f.far !== far) {
        f.near = near
        f.far = far
        body.geometry = suit(f.cut, near, f.visitor, far)
        body.material.uniforms.ornate.value = Number(near)
      }
      // Sample once at breast height for the suit and anything held.
      // Refresh even frozen figures when the room's probes finish loading.
      if (probe) {
        const height = f.peer ? mix(1.31, f.peer.height + 0.516, f.peer.sit) : 1.31
        const x = g.position.x,
          y = g.position.y + height * g.scale.y,
          z = g.position.z
        const sampled = probe(x, y, z, room, sampleRGB)
        const light = body.material.uniforms.houseLight.value
        if (sampled) light.fromArray(sampled)
        else light.set(1, 1, 1)
        if (probeDirection) {
          const moment = probeDirection(x, y, z, room, sampleRGB)
          const direction = body.material.uniforms.houseDirection.value
          if (moment) direction.fromArray(moment)
          else direction.set(0, 0, 0)
        }
      }
      if (reduced && !p && f.frozen) continue
      if (!f.visitor && f.cut === 1 && houseTime) {
        f.wall = now / 1000
        f.dial = houseTime(now)
      }
      // Slow only the tiny resting breath at the back of a crowded room.
      // Walking, seat changes, gestures and moving light remain immediate.
      if (far && !power && !f.peer.gesture && !f.peer.travel && !f.peer.release && !f.peer.handoff) {
        if (f.frozen === reduced && f.lastPose === f.activity && now < f.nextPose) continue
        f.lastPose = f.activity
        f.nextPose = now + 72 + (f.seed % 4) * 7
      } else f.nextPose = 0
      f.frozen = reduced
      const outdoor = room.id === 'promenade' || room.id === 'orangery'
      body.material.uniforms.daylight.value = Number(outdoor)
      body.material.uniforms.chill.value = Number(coolRooms.has(room.id))
      const floor = shadow.material.uniforms.projection.value
      // Sun azimuth is shared with the garden light map.
      const azimuth = (outdoor ? atan2(0.53, 0.84) : 0.547) - g.rotation.y
      const reach = outdoor ? 0.85 : 0.43
      floor.set(reach * sin(azimuth), reach * cos(azimuth), outdoor ? 0.91 : 0.44)
      // The animation clock can stop under a menu while wall time
      // advances. Never replay an old swing on return or re-entry.
      const hear = visitorStep && free && !reduced && current === room && d < 5 && !f.deck
      if (!hear || now - f.heardAt > 350) f.raised = 0
      f.heardAt = hear ? now : -Infinity
      bone.dress(
        f,
        reduced ? 0 : seconds,
        travelled / g.scale.z,
        power,
        f.attention,
        clamp(journey?.bearing ?? angle, -0.88, 0.88),
        power > 0.01,
        journey,
      )
      // A walking visitor, resident or guest actually planted a heel.
      if (hear && d < closestStep && f.footStrike >= 0 && (f.guest || f.inHouse || (!f.visitor && journey))) {
        const land = f.footStrike * 2,
          sole = shadow.material.uniforms.sole.value
        const x = sole.getComponent(land) * g.scale.x,
          z = sole.getComponent(land + 1) * g.scale.z
        const c = cos(g.rotation.y),
          s = sin(g.rotation.y)
        closestStep = d
        heelX = g.position.x + x * c + z * s
        heelZ = g.position.z + z * c - x * s
      }
    }
    // Emit at most one real contact from this frame, closest first.
    if (closestStep < 5) visitorStep(heelX, heelZ)
    shadows.update(visible)
  }
  return { actor, remove, animate, greet, light }
}
