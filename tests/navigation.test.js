import assert from 'node:assert/strict'
import test from 'node:test'
import { tables, roomAt, distance, clear, sight, table } from '../public/plan.js'
import {
  advance,
  arrive,
  bindNavigation,
  configure,
  keys,
  me,
  placeMe,
  seated,
  setSeat,
  steer,
  stop,
  walk,
  walkingTo,
} from '../public/navigation.js'

test('the nearby seat action reaches the same standing point without waiting for a draw', async () => {
  const crown = table('crown')
  let visits = 0
  const arrived = () => visits++
  configure({})
  bindNavigation({})
  placeMe(0, 7.32)
  assert.ok(walk(crown, arrived))
  assert.equal(walkingTo(), crown, 'a guided walk remains a walk')
  for (let i = 0; i < 30 && walkingTo(); i++) advance(0.05, true, false)
  await Promise.resolve()
  assert.equal(visits, 1)
  const landing = { ...me }

  placeMe(0, 7.32)
  assert.ok(walk(crown, arrived, false, { takeSeat: true }))
  assert.equal(walkingTo(), null)
  assert.deepEqual(me, landing)
  assert.equal(visits, 1, 'the checked arrival runs after the input handler')
  await Promise.resolve()
  assert.equal(visits, 2)
})

test('a distant table, a partition and the locked gate still constrain a seat request', () => {
  configure({})
  bindNavigation({})
  const unexpected = () => assert.fail('unexpected instant arrival')
  for (const [x, z, id] of [
    [0, 9, 'crown'],
    [15.75, 25.75, 'pact'],
    [0, 7.32, 'tour'],
  ]) {
    placeMe(x, z)
    assert.ok(walk(table(id), unexpected, false, { takeSeat: true }))
    assert.equal(walkingTo(), table(id))
    assert.deepEqual([me.x, me.z], [x, z])
    stop()
  }
  placeMe(0, 7.32)
  assert.equal(walk(table('eclipse'), unexpected, false, { takeSeat: true }), false)
  assert.equal(walkingTo(), null)
})

// Exercise exactly the same module used by 3D, the journal and room view.
// Resetting the view callbacks simulates a graphics handoff, not a new player.
test('every table has the same legal arrival on foot, direct, and after a rendering handoff', async () => {
  let visits = 0
  const reached = () => visits++
  const origin = { x: 0, z: 7.32 }
  for (const t of tables) {
    configure({})
    bindNavigation({})
    placeMe(origin.x, origin.z)
    assert.ok(walk(t, reached, true), t.id)
    for (let tick = 0; walkingTo(); tick++) {
      assert.ok(tick < 500, 'stuck walking to ' + t.id)
      if (tick === 2) bindNavigation({ prepare() {} })
      advance(0.112, true, true)
      assert.ok(clear(me.x, me.z, true), t.id)
    }
    await Promise.resolve()
    const onFoot = { ...me }
    const r = roomAt(me.x, me.z)
    assert.equal(r.id, t.room, t.id)
    assert.ok(distance(me, t) <= t.radius + 1.54 && sight(me, t, r), t.id)
    configure({ travel: 'direct' })
    placeMe(origin.x, origin.z)
    assert.ok(walk(t, reached, true), t.id)
    assert.deepEqual(me, onFoot, t.id)
    await Promise.resolve()
  }
  assert.equal(visits, 2 * tables.length)
})

test('losing vault access rejects both a shortcut and the next invalid stride', async () => {
  configure({})
  bindNavigation({})
  placeMe(0, 7.32)
  const start = { ...me }
  const vault = table('eclipse')
  let visits = 0
  assert.equal(
    walk(vault, () => visits++, true),
    true,
  )
  assert.equal(arrive(false), false)
  assert.deepEqual(me, start)
  for (let i = 0; i < 256 && walkingTo(); i++) {
    advance(0.16, true, false)
    assert.ok(clear(me.x, me.z, false))
  }
  assert.equal(walkingTo(), null)
  await Promise.resolve()
  assert.equal(visits, 0)
  assert.notEqual(roomAt(me.x, me.z).id, vault.room)
})

test('changing view preserves a chair and the standing anchor until real input', () => {
  placeMe(0, 7.32)
  let rises = 0
  const start = { ...me }
  setSeat('crown-1')
  bindNavigation({ rise: () => rises++ })
  advance(0.12, true, true)
  assert.equal(seated().id, 'crown-1')
  assert.equal(me.x, start.x)
  assert.equal(me.z, start.z)
  keys.add('KeyW')
  advance(0.12, false, true)
  assert.equal(rises, 0)
  advance(0.12, true, true)
  assert.equal(seated(), null)
  assert.equal(rises, 1)
  stop()
  assert.ok(walk(table('mill'), () => assert.fail('interrupted walk arrived')))
  steer(0, -34)
  advance(0.05, true, true)
  assert.equal(walkingTo(), null)
  stop()
})
