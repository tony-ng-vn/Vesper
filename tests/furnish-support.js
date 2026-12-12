// Treat faces that share a vertex as a single piece. A component can rest
// on a different mesh (chips, soles, inset jewels), but a visible air gap
// between their bounding boxes means they cannot possibly touch.
import { Box3, Vector3 } from 'three'

export function supportFailures(table, room, vertices, faces, layout) {
  const id = table.id
  const { first, count, batch } = layout[id] || {}
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(count) ||
    count < 1 ||
    !vertices[batch]?.length ||
    first < 0 ||
    9 * (first + count) > faces.length
  )
    return [{ id, reason: 'missing geometry' }]
  // Compare the exact horizontal footprint. Exclude the Crown dais.
  const x = table.x - room.x,
    z = table.z - room.z,
    points = vertices[batch]
  const issues = []
  let edge = 0,
    low = Infinity
  for (let i = 0; i < points.length; i += 3) {
    low = Math.min(low, points[i + 1])
    if (points[i + 1] > 0.15) edge = Math.max(edge, Math.hypot(points[i] - x, points[i + 2] - z))
  }
  if (!Number.isFinite(edge) || !Number.isFinite(low)) return [{ id, reason: 'invalid geometry' }]
  if (edge > table.radius + 0.105) issues.push({ id, reason: 'outside table rim', edge })
  if (low > 0.003 || low < -0.004) issues.push({ id, reason: 'foot misses floor', low })
  const parent = Uint32Array.from({ length: count }, (_, i) => i)
  const shared = new Map()
  function root(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  // Table coordinates fit within 13 m of the room centre on a 0.2 mm grid.
  const quantize = (x) => Math.round(x * 5000)
  for (let i = 0; i < count; i++) {
    for (let v = 9 * (i + first), n = v + 9; v < n; v += 3) {
      const key =
        (quantize(faces[v]) * 131072 + quantize(faces[v + 1])) * 131072 + quantize(faces[v + 2])
      if (shared.has(key)) parent[root(i)] = root(shared.get(key))
      else shared.set(key, i)
    }
  }
  const parts = new Map()
  const at = new Vector3()
  for (let i = 0; i < count; i++) {
    const k = root(i)
    if (!parts.has(k)) parts.set(k, new Box3())
    const box = parts.get(k)
    for (let v = 9 * (i + first), n = v + 9; v < n; v += 3) box.expandByPoint(at.fromArray(faces, v))
  }
  const supported = [],
    loose = new Set()
  for (let box of parts.values()) {
    if (box.min.y < 0.003) supported.push(box)
    else loose.add(box)
  }
  // Start at the floor and flood through the support graph. Three
  // millimetres cover the quantization error in the packed Blender meshes.
  for (const piece of supported) {
    const bounds = piece.clone().expandByScalar(0.003)
    for (const other of loose)
      if (bounds.intersectsBox(other)) {
        loose.delete(other)
        supported.push(other)
      }
  }
  if (loose.size && low <= 0.003)
    issues.push({
      id,
      reason: 'unsupported pieces',
      count: loose.size,
      example: [...loose].slice(0, 3).map((b) =>
        b
          .getCenter(at)
          .toArray()
          .map((x) => +x.toFixed(3)),
      ),
    })
  return issues
}
