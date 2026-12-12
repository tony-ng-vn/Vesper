// CPU checks for the isolated toy fixture. No browser or game server here.
import test from 'node:test'
import assert from 'node:assert/strict'
import { arena, motes, pieces, step } from './effects-physics.js'

test('Toy arena rejects unsupported sizes and uses fixed physical time', () => {
  for (const size of [0, -1, 4.5, Number.NaN, 501]) assert.throws(() => arena(size))
  assert.equal(step, 1 / 120)
})
for (const count of [20, 100, 200])
  test(count + ' toys retain every body and point across two launches', () => {
    const model = arena(count)
    const initial = model.snapshot()
    const { bodies, points, charge } = model
    assert.equal(model.total, count * 8)
    assert.equal(model.sparks, count * 24)
    assert.equal(bodies.length, count * pieces * 8)
    assert.equal(points.length, count * motes * 3)
    function launch() {
      for (let i = 0; i < 96; i++) model.advance()
      assert.equal(model.time, 96 / 120)
      assert.ok(points.every(Number.isFinite))
      assert.ok(bodies.every(Number.isFinite))
      for (let i = 0; i < model.total; i++) {
        const k = 8 * i
        assert.equal(bodies[k + 3], i % count)
        assert.ok(Math.abs(bodies[k]) < model.width * 0.5)
        assert.ok(Math.abs(bodies[k + 2]) < model.depth * 0.5)
        assert.ok(bodies[k + 1] > 0.05)
        const q = Math.hypot(bodies[k + 4], bodies[k + 5], bodies[k + 6], bodies[k + 7])
        assert.ok(Math.abs(q - 1) < 1e-5)
      }
      const end = model.snapshot()
      assert.ok(end.contacts > 0 && end.grounded > 0)
      assert.notEqual(end.hash, initial.hash)
      return end
    }
    const first = launch()
    model.reset()
    assert.equal(model.bodies, bodies)
    assert.equal(model.points, points)
    assert.equal(model.charge, charge)
    assert.deepEqual(model.snapshot(), initial)
    assert.deepEqual(launch(), first)
  })

test('Both renderers retain equal geometry, 480 points and fixed transform storage', async () => {
  const { effects } = await import('./effects-scene.js')
  const sim = arena(20)
  function check(pooled) {
    let held
    const fake = {
      getDrawingBufferSize: (size) => size.set(960, 540),
      render: (scene) => {
        held = scene
      },
      renderLists: { dispose() {} },
    }
    const pass = effects(fake, sim, pooled)
    pass.render(0)
    const first = held.children.slice()
    assert.equal(pass.objects, pooled ? 9 : 182)
    assert.ok(pass.bytesStored > pass.bytesUploaded)
    sim.advance()
    pass.render(sim.time)
    let triangles = 0,
      points = 0
    for (const [i, o] of held.children.entries()) {
      assert.equal(o, first[i])
      const geometry = o.geometry
      if (o.isPoints) points += geometry.attributes.position.count
      else triangles += (geometry.index.count / 3) * (geometry.instanceCount ?? 1)
    }
    assert.equal(points, 480)
    pass.dispose()
    assert.equal(held.children.length, 0)
    sim.reset()
    return triangles
  }
  assert.equal(check(true), check(false))
})
