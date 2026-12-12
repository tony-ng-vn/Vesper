// Widths are metres. Receiver heights match the upper faces in tableModel.
// The bake and the renderer share one layout, including the second surface
// above the cloth on raised game boards.
const boards = {}
for (const [height, half, games] of [
  [1.1, 0.98, ['mill', 'blind']],
  [1.1, 1.3, ['five']],
  [
    1.12,
    0.87,
    [
      'orbit',
      'tour',
      'pairs',
      'word',
      'mirror',
      'garden',
      'walls',
      'trail',
      'stack',
      'maze',
      'path',
      'magic',
      'rect',
      'seven',
      'route',
      'constellation',
    ],
  ],
  [1.1215, 0.89, ['sow']],
  [1.0785, 0.9, ['tower', 'pyramid']],
  [1.099, 0.95, ['goats', 'fence']],
  [1.133, 0.88, ['cube', 'cubes', 'bingo', 'ledger', 'sum', 'difference']],
  [1.1475, 0.75, ['relay']],
  [1.1475, 1.02, ['eclipse']],
])
  for (const id of games) boards[id] = { id, height, half }

// Bespoke foil work uses the same unwrapped chart as the table shadows.
// The small chip dies on the card sheets sit under their solid centre pips.
const cards = [
  'small',
  'recall',
  'claim',
  'river',
  'draw',
  'twenty',
  'memory',
  'stairs',
  'weights',
  'risk',
  'flags',
  'formula',
  'oracle',
]
const chips = ['bid', 'stock', 'veil', 'pact', 'bound']

function press(t, dx, dz, y, kind, chip) {
  const token = !chip && kind === 4 && Math.abs(y - 1.1285) < 0.0002
  if (chip) {
    const n = Math.round((y - 1.0145) / 0.044)
    if (kind !== 1 || n < 1 || n > 3 || Math.abs(y - 1.0145 - 0.044 * n) > 0.0002) return
  } else if (!token && (kind !== 4 || Math.abs(y - 1.022) > 0.0002)) return
  const offset = token ? Math.atan2(0.51, 0.68 * t.radius) : 0
  const step = Math.PI / 3
  const a = step * Math.round((Math.atan2(dx, dz) - offset) / step)
  const x = dx * Math.cos(a) - dz * Math.sin(a)
  const z = dz * Math.cos(a) + dx * Math.sin(a)
  const pitch = chip ? 0.261 : 0.21
  const j = Math.round(x / pitch)
  if (!token && Math.abs(j) > 1) return
  const u = token ? (x - 0.51) / 0.172 : (x - j * pitch) / (chip ? 0.192 : 0.196)
  const v =
    (z - (token ? 0.68 : chip ? 0.593 : 0.704) * t.radius) / (token ? 0.172 : chip ? 0.192 : 0.303)
  if (Math.max(Math.abs(u), Math.abs(v)) > 0.501) return
  return [
    token ? 1 : j + 1,
    0.5 + u * (token ? (0.9 * 62) / 196 : 0.9),
    0.5 - v * (token ? (0.9 * 62) / 303 : 0.9),
  ]
}

export function receivers(room) {
  const mats = room.games.filter((id) => id !== 'seal' && id !== 'crown')
  return [
    ...mats.map((id) => ({ id, height: 0 })),
    ...mats.filter((id) => boards[id]).map((id) => boards[id]),
    ...mats
      .filter((id) => cards.includes(id) || chips.includes(id))
      .flatMap((id) =>
        [0, 1, 2].map((slot) => ({
          id,
          height: -1,
          print: chips.includes(id) ? 'chip' : 'card',
          slot,
        })),
      ),
  ]
}

// A shipped 192 px square fits up to ten charts across within WebGL2's
// 2048px floor. Rows are top-to-bottom on disk, bottom-to-top in UV.
export function layout(cells) {
  const rows = Math.ceil(cells.length / 10) || 1
  return { cols: Math.ceil(cells.length / rows), rows }
}

export function coverTables(T, group, room) {
  const atlas = group.userData.maps?.baize
  if (!atlas) return
  const cells = receivers(room)
  const { cols, rows } = layout(cells)
  // WebGL2 guarantees only sixteen fragment samplers. The Arena's stone
  // floor never uses parquet. Other rooms need no Crown lighting.
  const field = room.id === 'arena' ? 'parquet' : 'feltLight'
  group.userData.full.uniforms[field] = { value: atlas }
  for (const obj of group.children) {
    const t = obj.userData.table
    if (!t || obj.userData.low) continue
    const cloth = cells.findIndex((s) => s.id === t.id && !s.height)
    if (cloth < 0) continue
    const board = cells.indexOf(boards[t.id])
    const print = cells.findIndex((s) => s.id === t.id && s.print)
    const decks = print >= 0 && cells[print].print === 'card' && t.id !== 'oracle' && t.id !== 'formula'
    const g = obj.geometry
    const { position, normal, finish } = g.attributes
    const coords = new Uint16Array(position.count * 2)
    const assign = (i, cell, u, v) => {
      coords[i * 2] = Math.round((((cell % cols) + u) * 65535) / cols)
      // Split the vertical coordinate into two ranges. This keeps
      // ink contrast independent of shadow density without an attribute.
      const ty = (rows - 1 - Math.floor(cell / cols) + v) / rows
      coords[i * 2 + 1] = Math.round((ty + Number(!!cells[cell].print)) * 32767.5)
    }
    const x = t.x - room.x,
      z = t.z - room.z
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i)
      // The red decks use a seal and the exposed edges of their stacked
      // leaves. Both dies fit under the hidden diamonds of the outer cards.
      if (decks && finish.getX(i) === 4) {
        const dx = position.getX(i) - x,
          dz = position.getZ(i) - z
        const j = Math.round(dx / 0.392),
          x0 = dx - 0.392 * j
        if (Math.abs(j) <= 1 && Math.abs(dz) < 0.243) {
          if (Math.abs(y - 1.164) < 0.0002 && normal.getY(i) > 0.999 && Math.abs(x0) < 0.063) {
            assign(
              i,
              print + 2,
              0.5 + (x0 * 0.9 * 48) / (0.12445 * 196),
              0.5 - (dz * 0.9 * 48) / (0.12445 * 303),
            )
            continue
          }
          if (
            Math.abs(normal.getY(i)) < 0.001 &&
            Math.abs(Math.abs(y - 1.071) - 0.065) < 0.0002 &&
            Math.abs(Math.abs(x0) - 0.1575) < 0.0002 &&
            Math.abs(Math.abs(dz) - 0.242) < 0.0002
          ) {
            const across = Math.abs(normal.getX(i)) > 0.999 ? dz / 0.484 : x0 / 0.315
            assign(
              i,
              print,
              0.5 + (across * 0.9 * 28) / 196,
              0.5 + ((y - 1.071) * 0.9 * 50) / (0.13 * 303),
            )
            continue
          }
        }
      }
      if (normal.getY(i) < 0.999) continue
      if (print >= 0) {
        const uv = press(
          t,
          position.getX(i) - x,
          position.getZ(i) - z,
          y,
          finish.getX(i),
          cells[print].print === 'chip',
        )
        if (uv) {
          assign(i, print + uv[0], uv[1], uv[2])
          continue
        }
      }
      // The two upward faces of the stepped baize sit at 994 and 1006 mm.
      const cell =
        finish.getX(i) === 4 && Math.abs(y - 1) < 0.0061
          ? cloth
          : board >= 0 && Math.abs(y - cells[board].height) < 0.0002
            ? board
            : -1
      if (cell < 0) continue
      const scale = 0.5 / (cells[cell].half || t.radius)
      const u = 0.5 + scale * (position.getX(i) - x)
      const v = 0.5 - scale * (position.getZ(i) - z)
      assign(i, cell, u, v)
    }
    g.setAttribute('uv', new T.BufferAttribute(coords, 2, true))
  }
}
