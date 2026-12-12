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

export function receivers(room) {
  const mats = room.games.filter((id) => id !== 'seal' && id !== 'crown')
  return [
    ...mats.map((id) => ({ id, height: 0 })),
    ...mats.filter((id) => boards[id]).map((id) => boards[id]),
  ]
}

export function coverTables(T, group, room) {
  const atlas = group.userData.maps?.baize
  if (!atlas) return
  const cells = receivers(room)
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
    const g = obj.geometry
    const { position, normal, finish } = g.attributes
    const coords = new Uint16Array(position.count * 2)
    const x = t.x - room.x,
      z = t.z - room.z
    for (let i = 0; i < position.count; i++) {
      if (normal.getY(i) < 0.999) continue
      const y = position.getY(i)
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
      coords[i * 2] = Math.round(((cell + u) * 65535) / cells.length)
      coords[i * 2 + 1] = Math.round(v * 65535)
    }
    g.setAttribute('uv', new T.BufferAttribute(coords, 2, true))
  }
}
