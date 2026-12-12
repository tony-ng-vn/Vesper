import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cases } from '../public/cases.js'
import { caseInView } from '../public/objects.js'
import { clear, distance, room, roomAt, route, table, traversable } from '../public/plan.js'

function before(p, d = 1.35) {
  const side = Math.abs(p.x) > Math.abs(p.z)
  const eye = { x: p.x - (side ? d * Math.sign(p.x) : 0), z: p.z - (side ? 0 : d * Math.sign(p.z)) }
  eye.yaw = Math.atan2(eye.x - p.x, eye.z - p.z)
  return eye
}

test('All sixteen cabinets can be approached and lead to their actual tables', () => {
  assert.equal(cases.length, 16)
  const visited = new Set()
  for (const p of cases) {
    const eye = before(p)
    assert.ok(clear(eye.x, eye.z), p.id)
    assert.equal(caseInView(eye), p)
    assert.equal(caseInView({ ...eye, yaw: eye.yaw + Math.PI }), undefined)
    assert.equal(caseInView({ ...eye, pitch: -1 }), undefined)
    assert.equal(caseInView({ ...eye, pitch: 1 }), undefined)
    assert.equal(caseInView(before(p, 3)), undefined)
    assert.ok(route({ x: 0, z: 7.32 }, eye, 0.32).length, p.id)
    for (const id of room(p.target).games) {
      visited.add(id)
      const t = table(id)
      const path = route(eye, t, t.radius + 1.54)
      let last = eye
      for (const point of path) {
        assert.ok(traversable(last, point), p.id + ' → ' + id)
        last = point
      }
      assert.equal(roomAt(last.x, last.z)?.id, p.target)
      assert.ok(distance(t, last) <= t.radius + 1.54)
    }
  }
  assert.equal(visited.size, 14)
})

test('A pillar, doorway or another room cannot activate a shelf', () => {
  const obscured = { x: 7.63, z: -9.52, yaw: -0.5 }
  assert.equal(clear(obscured.x, obscured.z), true)
  assert.equal(caseInView(obscured), undefined)
  assert.equal(caseInView({ x: 0, z: -10, yaw: 0 }), undefined)
  assert.equal(caseInView({ x: 4.82, z: -12.5, yaw: Math.PI }), undefined)
  assert.equal(caseInView({ x: 6.3, z: -9.95, yaw: 0 }), undefined)
})
