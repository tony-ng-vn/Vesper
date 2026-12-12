import assert from 'node:assert/strict'
import test from 'node:test'
import { clear, distance, room, roomAt, route, traversable } from '../public/plan.js'
import { journeys } from '../public/folio.js'
import { nextVisit, objectIn, readingFor } from '../public/objects.js'

test('objects are approachable without walking through the furniture', () => {
  const start = { x: 0, z: 7.32 }
  let from = start
  for (const id of ['library', 'kitchen', 'dorm', 'scribe']) {
    const item = objectIn(id)
    assert.equal(roomAt(item.x, item.z)?.id, id)
    assert.equal(clear(item.x, item.z), false, 'target lies on the furniture')
    // The kitchen's map destination is on the supper bench. Stop at the
    // reachable end of the map route, just as normal room travel does.
    const r = room(id)
    const entrance = route(start, { x: r.x, z: r.z + 4 }, 1.75).at(-1)
    assert.ok(entrance && clear(entrance.x, entrance.z), id)
    for (const origin of [start, from, entrance]) {
      const path = route(origin, item, 0.59 + 1.54)
      assert.ok(path.length, id)
      let last = origin
      for (const point of path) {
        assert.ok(traversable(last, point), id)
        last = point
      }
      assert.equal(roomAt(last.x, last.z)?.id, id)
      assert.ok(distance(last, item) <= 2.13)
      from = last
    }
  }
  assert.equal(objectIn('vault'), undefined)
})
test('the open book follows saved tables without visiting a locked room', () => {
  const guest = { ledger: { cipher: { finished: 1 } } }
  assert.deepEqual(readingFor(guest, {}), { id: 'tour', saved: false })
  assert.equal(readingFor(guest, { marks: 'seven' }).id, 'tour')
  const marks = ['mill', 'crown', 'seal', 'eclipse', 'toString', '', {}, 1]
  assert.deepEqual(readingFor(guest, { marks }), { id: 'crown', saved: true })
  assert.deepEqual(readingFor({ ...guest, open: true }, { marks }), { id: 'eclipse', saved: true })
})
test('the note in the trunk follows the same nine journal stops', () => {
  const me = { ledger: { scale: { wins: 10 } } }
  for (const [i, { ids, notes }] of journeys.entries()) {
    for (const [j, id] of ids.entries()) {
      assert.deepEqual(nextVisit(me), { id, season: i + 1, note: notes[j] })
      me.ledger[id] = { finished: 1 }
    }
  }
  assert.equal(nextVisit(me), undefined)
})
