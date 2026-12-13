import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { start, view, play } from '../server/games.js'
import { harvestChoices } from '../scripts/granary.js'
import { orders, censusCSV } from '../scripts/granary-census.js'

test('Granary aggregates reconcile by rotations and by ordered deals. The six examples solve independently', () => {
  const csv = readFileSync(new URL('../docs/checks/granary-census.csv', import.meta.url), 'utf8')
  const rows = csv
    .trimEnd()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
  assert.equal(rows.length, 6)
  const reports = orders.map((order) => {
    const values = rows.filter((row) => row[0] === order)
    return [
      order + ' stride 1 classes 1398500 nodes 1',
      ...values.map((row) => row.slice(1).join(' ')),
    ].join('\n')
  })
  assert.equal(censusCSV(...reports), csv)
  assert.throws(() => censusCSV(reports[0], reports[1].replace('stride 1 ', 'stride 101 ')))
  for (const [order, outcome, , , digits] of rows) {
    const s = start('sow')
    if (order === orders[0]) delete s.harvestPick
    s.b = Array.from(digits, Number)
    const proof = harvestChoices(view(s, 0))
    assert(!proof.capped)
    assert.equal(Math.sign(proof.best), { first: 1, draw: 0, second: -1 }[outcome])
  }
})

test('The same opening board can reverse the winning side in either direction', () => {
  for (const [digits, old, current] of [
    ['111111411432', -1, 1],
    ['111111111332', 1, -1],
  ]) {
    for (const legacy of [false, true]) {
      const s = start('sow')
      if (legacy) delete s.harvestPick
      s.b = Array.from(digits, Number)
      const proof = harvestChoices(view(s, 0))
      assert(!proof.capped)
      assert.equal(proof.best, legacy ? old : current)
      if (legacy || current <= 0) continue
      const wins = proof.choices.filter((m) => m.net > 0)
      assert.deepEqual(wins.map((m) => m.id).sort(), ['11', '13'])
      for (const { id } of wins) {
        const next = structuredClone(s)
        assert(play(next, 0, id))
        assert.deepEqual(next.score, [5, 0])
      }
    }
  }
})
