// Value only the opening decision. Both players solve every continuation
// with the actual draw value after either purchase or a discarded lot.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { firstSale, opal, railKey } from '../server/opal.js'
import { prices } from '../server/opal-book.js'
import { cpu } from './bot-tools.js'

const begin = cpu()
const digest = createHash('sha256')
const zero = [0, 0, 0]
const bids = Array.from({ length: 19 }, (_, i) => i)
const seen = new Set()
const result = {}
function measure(lots) {
  const key = railKey(lots, 0)
  if (seen.has(key)) return
  seen.add(key)
  const mark = 1 << (2 * lots[0])
  const states = {}
  for (const draw of [0, 1, -1, 0.5, -0.5]) {
    const game = opal(lots, draw)
    const policy = game.policy(18, 18, zero, zero)
    states[draw] = {
      draw,
      expected: policy.expected,
      own: draw ? prices[railKey(lots, draw)] : policy.weights,
      buy: bids.map((i) => i && game.value(1, 18 - i, 18, mark, 0)),
      tie: game.value(1, 18, 18, 0, 0),
    }
  }
  function compare(label, expected, buy, sell, tie, own, rival) {
    function values(weights) {
      return bids.map((j) =>
        weights.reduce((sum, p, i) => sum + p * (i === j ? tie : i > j ? buy[i] : -sell[j]), 0),
      )
    }
    const average = (line) => rival.reduce((sum, p, j) => sum + p * line[j], 0)
    const proper = values(own)
    assert(Math.abs(Math.min(...proper) - expected) < 1e-8)
    assert(Math.abs(average(proper) - expected) < 1e-8)
    const row = (result[label] ??= {})
    for (const [kind, weights] of [
      ['strict', states[0].own],
      ['varied', prices[key]],
    ]) {
      const line = values(weights)
      const worst = Math.min(...line)
      const offer = line.indexOf(worst)
      const loss = (expected - worst) / 2
      const against = (expected - average(line)) / 2
      assert(loss >= against - 1e-8 && against >= -1e-8)
      const measures = (row[kind] ??= { vulnerable: 0, total: 0, against: 0, max: -1 })
      measures.vulnerable += Number(loss > 1e-9)
      measures.total += loss
      measures.against += against
      if (loss > measures.max) {
        measures.max = loss
        measures.order = lots.map((x) => 'AJO'[x]).join('')
        measures.counter = offer
      }
      digest.update(JSON.stringify([label, kind, lots, offer, loss, against]) + '\n')
    }
  }
  for (const { draw, expected, buy, tie, own } of Object.values(states)) {
    const other = states[-draw]
    compare('draw ' + draw, expected, buy, other.buy, tie, own, other.own)
  }
  for (const rank of [1, -1]) {
    const { expected, weights } = firstSale(lots, rank)
    const sale = states[1].buy
    compare(
      'purchase ' + rank,
      expected,
      sale,
      sale,
      firstSale(lots.slice(1), rank).expected,
      weights,
      firstSale(lots, -rank).weights,
    )
  }
}
function visit(lots, left) {
  if (lots.length === 8) measure(lots)
  for (let i = 0; i < 3; i++)
    if (left[i]) {
      left[i]--
      visit([...lots, i], left)
      left[i]++
    }
}
visit([], [3, 3, 2])
assert.equal(seen.size, 280)
assert.equal(result['draw 0'].strict.vulnerable, 0)
assert(result['draw 0'].varied.max <= 0.06 + 1e-8)
console.log(
  JSON.stringify({ classes: seen.size, result, cpuUs: cpu() - begin, hash: digest.digest('hex') }),
)
