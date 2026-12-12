import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry } from 'three'
import { supportFailures } from './furnish-support.js'

const room = { x: 24, z: -24 }
const table = { id: 'test', x: 29.5, z: -18.5, radius: 1.55 }
function box(x, y, z, w, h, d) {
  return Array.from(
    new BoxGeometry(w, h, d).translate(x + 5.5, y + h / 2, z + 5.5).toNonIndexed().attributes.position
      .array,
  )
}
function scene(...items) {
  const positions = Float32Array.from(items.flat())
  // Prepend a dummy wall to both streams to exercise the exported offsets.
  const faces = new Float32Array(9 + positions.length)
  faces.set(positions, 9)
  return supportFailures(table, room, [new Float32Array(3), positions], faces, {
    test: { batch: 1, first: 1, count: positions.length / 9 },
  }).map((problem) => problem.reason)
}
const foot = box(0, 0, 0, 0.6, 1, 0.6)
const cloth = box(0, 1, 0, 2, 0.08, 2)
const chip = (y) => box(0.75, y, 0, 0.2, 0.03, 0.2)
test('A pile of chips can be supported through several meshes in any order', () => {
  assert.deepEqual(scene(chip(1.11), cloth, chip(1.08), foot), [])
  assert.deepEqual(scene(foot, cloth, chip(1.081)), [])
})
test('The room audit detects a missing plinth, hovering tokens and sunken feet', () => {
  assert.deepEqual(scene(box(0, 0.1, 0, 0.6, 0.9, 0.6), cloth), ['foot misses floor'])
  assert.deepEqual(scene(foot, cloth, chip(1.2)), ['unsupported pieces'])
  assert.deepEqual(scene(box(0, -0.06, 0, 0.6, 1.06, 0.6), cloth), ['foot misses floor'])
})
test('Unscaled board coordinates are caught even when a line is at the correct height', () => {
  assert.deepEqual(scene(foot, cloth, box(0, 1.08, 4, 0.45, 0.01, 0.01)), [
    'outside table rim',
    'unsupported pieces',
  ])
})
