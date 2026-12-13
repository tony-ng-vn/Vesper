import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  crownSwing,
  oracleValue,
  twentyValue,
  cubeValue,
  diceValue,
  covenantValue,
  tickerValue,
} from '../scripts/table-values.js'
import { openingStudy, openingTrial } from '../scripts/opening-study.js'

test('The Oracle distinguishes the live alternating race and an equal-turn experiment', () => {
  assert.deepEqual(oracleValue(), { first: 2 / 3, second: 1 / 3, equal: 1 / 2 })
})
test('Twenty One has a strict first-seat deficit even with optimal stopping', () => {
  const value = twentyValue()
  assert.deepEqual(value.holds, [17, 18, 19, 20, 21])
  assert.equal(value.margin, '-149829529020869350912726284921456263910000')
  assert(Math.abs(value.score - 0.42508523548956534) < 1e-12)
})
test('Every archived die path can be copied and sixteen reach the maximum', () => {
  const result = cubeValue()
  assert.equal(result.best, 31)
  assert.equal(result.optimal.length, 16)
  assert(result.optimal.includes('RRRDDRDD'))
})
test('Discard counts, repeated betrayal and price rhythms reproduce the published arithmetic', () => {
  const dice = diceValue()
  assert.equal(dice.unique, 1056)
  assert.equal(dice.tie, 81882)
  assert.equal(covenantValue().paths, 4096)
  const ticker = tickerValue()
  assert.equal(ticker.ties, 744)
  assert.equal(ticker.total, 5832)
})
test('Opening experiments change exactly one planned action and preserve earlier decisions', () => {
  const random = Math.random
  for (const id of ['oracle', 'dice', 'constellation', 'order', 'twenty']) {
    const r = openingTrial(id, 0)
    assert.deepEqual(openingTrial(id, 0), r)
    assert.equal(Math.random, random)
    for (const { fork, branch } of r.changes) {
      const { step, seat, plan, different } = fork
      assert.deepEqual(r.base.actions[step], [seat, plan])
      assert.deepEqual(branch.actions[step], [seat, different])
      assert.notEqual(plan, different)
      assert.deepEqual(branch.actions.slice(0, step), r.base.actions.slice(0, step))
    }
  }
  const summary = openingStudy('dice', 4)
  assert.equal(summary.matches, 12)
  assert.equal(summary.checked, 60)
  assert.equal(summary.decisions, 120)
  assert.equal(summary.alternatives[2], 0)
})

test('A losing Crown seat can burn either leader’s winning rank against fixed replies', () => {
  assert.deepEqual(crownSwing(), [
    { order: [6, 1], winner: 1, score: [7, 9, 0] },
    { order: [1, 6], winner: 0, score: [8, 7, 0] },
  ])
})
