import assert from 'node:assert/strict'
import { test } from 'node:test'
import { firstSale, opal } from '../server/opal.js'

test('An opening guaranteed in an ordinary auction can concede first purchase for five coins', () => {
  const order = [0, 0, 1, 1, 2, 1, 0, 2]
  const empty = [0, 0, 0]
  const ordinary = opal(order).policy(18, 18, empty, empty)
  assert.equal(ordinary.weights[4], 1)
  const buy = opal(order, 1)
  const advance = (value) => (value + 1) / 2
  // The opponent pays five for Amber and holds a level game.
  const exposed = advance(-buy.value(1, 13, 18, 1, 0))
  assert(Math.abs(exposed - 0.107082) < 1e-6)
  const high = firstSale(order, 1)
  const low = firstSale(order, -1)
  assert(Math.abs(high.weights[5] - 0.276984) < 1e-6)
  assert(Math.abs(high.weights[6] - low.weights[5]) < 1e-10)
  assert(Math.abs(low.weights[6] - high.weights[5]) < 1e-10)
  assert(Math.abs(advance(high.expected) - exposed - 0.437809) < 1e-6)
  assert(Math.abs(advance(low.expected) - exposed - 0.348027) < 1e-6)
})
