import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view, play } from '../server/games.js'
import { room, table, tables, clear, route, traversable, sight, distance } from '../public/plan.js'

test('round recap only exposes completed commitments including a tied group bid', () => {
  const s = start('crown', ['North', 'East', 'West'])
  const before = JSON.stringify(view(s, 2))
  play(s, 0, '6')
  play(s, 1, '6')
  assert.equal(JSON.stringify(view(s, 2)), before)
  assert.equal(view(s, 0).reveal, undefined)
  play(s, 2, '1')
  assert.deepEqual(view(s, 2).reveal, { round: 1, winner: -1, ranks: [6, 6, 1], points: 3 })
  const second = JSON.stringify(view(s, 1))
  play(s, 0, '2')
  assert.equal(JSON.stringify(view(s, 1)), second)
  assert.equal(view(s, 1).reveal.round, 1)
})
test('numeric distractors include the answer once with no fixed sorted slot', () => {
  for (const id of ['tower', 'cubes', 'rect']) {
    const indexes = new Set()
    for (let n = 0; n < 70; n++) {
      const s = start(id)
      const values = view(s, 0)
        .actions.map((a) => Number(a.id))
        .sort((a, b) => a - b)
      assert.equal(new Set(values).size, values.length)
      const k = values.indexOf(Number(s.answer))
      assert.ok(k >= 0 && values[0] >= 0)
      indexes.add(k)
    }
    assert.ok(indexes.size > 1, id)
  }
})
test('automatic paths clear the entire segment and finish facing an accessible seat', () => {
  const home = { x: 0, z: 7.32 }
  for (let dest of tables) {
    let prev = home
    const path = route(home, dest, dest.radius + 1.54, true)
    for (let point of path) {
      assert.ok(traversable(prev, point, true), dest.id)
      prev = point
    }
    assert.ok(distance(prev, dest) <= dest.radius + 1.54, dest.id)
    assert.ok(sight(prev, dest, room(dest.room)))
  }
})
test('walk starts beside a table without rounding inside its edge', () => {
  const me = { x: 2.1, z: 2.1 },
    dest = table('mill')
  assert.ok(clear(me.x, me.z))
  const path = route(me, dest, dest.radius + 1.54)
  assert.ok(path.length)
  assert.ok(traversable(me, path[0]))
  assert.equal(traversable({ x: 0, z: 3 }, { x: 0, z: -3 }), false)
})
test('council screens block labels and thin wall crossings', () => {
  const from = { x: 18, z: 25.89 },
    to = { x: 18, z: 27.06 }
  assert.ok(clear(from.x, from.z) && clear(to.x, to.z))
  assert.equal(traversable(from, to), false)
  assert.equal(sight(from, to, room('council')), false)
  assert.equal(sight({ x: 24, z: 24 }, { x: 24, z: 30 }, room('council')), true)
})
