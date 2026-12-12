// Measure the exposed door reveals and moulding joints on the actual room
// triangles. Two coplanar faces can swap depth ordering during a tiny pan.
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { makeRoomModel } from './room-model.js'
import { coverTables } from '../public/baize.js'
import { room } from '../public/plan.js'

const build = makeRoomModel({ coverTables })
const axis = new Vector3(0, 1, 0)
const failures = []
let checks = 0
for (const id of ['cards', 'arena']) {
  const group = build(room(id))
  group.updateMatrixWorld(true)
  for (const basic of id === 'arena' ? [false, true] : [false]) {
    const solids = group.children.filter(
      (o) =>
        o.geometry?.attributes.finish &&
        !o.userData.chairs &&
        !o.userData.table &&
        (o.userData.basic == null || o.userData.basic === basic),
    )
    for (let side = 0; side < 4; side++) {
      const turn = (p) => new Vector3(...p).applyAxisAngle(axis, side * Math.PI / 2)
      const test = (label, point, direction, distance) => {
        const ray = new Raycaster(turn(point).add(group.position), turn(direction), 0, distance + 0.001)
        const contacts = ray.intersectObjects(solids, false)
        checks++
        if (contacts.length !== 1 || Math.abs(contacts[0].distance - distance) > 0.0001)
          failures.push([id, side, basic, label, contacts.map((h) => h.distance.toFixed(4))])
      }
      for (const s of [-1, 1]) {
        // Probe inside faces. The clear opening is 4.96 m throughout.
        for (const y of [0.207, 0.473])
          test('jamb', [2.39 * s, y, -11.821], [s, 0, 0], 0.09)
        test('lower courses', [4.113 * s, 0.349, -11.32], [0, 0, -1], 0.105)
        test('lintel', [2.49 * s, 5.73, -11.67], [0, 0, -1], 0.09)
        test('corner', [11.51 * s, 0.56, -11.632], [0, -1, 0], 0.06)
      }
    }
  }
}
if (failures.length) console.error(failures.slice(0, 6))
assert.equal(failures.length, 0, 'Expected a single exposed face at every junction')
console.log('Verified', checks, 'room moulding contacts')
