import assert from 'node:assert/strict'
import test from 'node:test'
import { seatsAt } from '../public/life.js'
import { seatBlend } from '../public/locomotion.js'

test('the eye clears the tall chair backs while sitting and rising, including a moving exit', () => {
  for (const seat of [seatsAt('crown')[0], seatsAt('mill')[0]]) {
    for (const sitting of [true, false]) {
      for (const offset of [0.78, 1, 1.5, 2.1, 2.68]) {
        const cushion = seat.height + 0.837
        const stand = 1.81
        for (let i = 0; i <= 240; i++) {
          const t = i / 240
          const { horizontal, vertical, lift } = seatBlend(seat, t, sitting)
          const depth =
            (sitting ? 1 - horizontal : horizontal) * (offset + (sitting ? 0 : 8 * 0.31 * t))
          const height = sitting
            ? stand + (cushion - stand) * vertical + lift
            : cushion + (stand - cushion) * vertical + lift
          if (depth >= 0.23 * seat.scale && depth <= 0.444 * seat.scale)
            assert.ok(height > 1.726 * seat.scale + 0.045, 'clear the front clipping plane')
          if (i === 0 || i === 240) {
            assert.equal(horizontal, t)
            assert.equal(vertical, t)
            assert.ok(Math.abs(lift) < 1e-12)
          }
        }
      }
    }
  }
})

test('lower domestic seats keep a single gentle motion in both directions', () => {
  for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const down = seatBlend({ kind: 'sofa' }, t, true)
    const up = seatBlend({ kind: 'sofa' }, 1 - t, false)
    assert.equal(down.horizontal, down.vertical)
    assert.ok(Math.abs(down.horizontal + up.horizontal - 1) < 1e-12)
    assert.ok(Math.abs(down.lift - up.lift) < 1e-12)
  }
})
