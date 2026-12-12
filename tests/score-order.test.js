import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scores } from '../public/review.js'

test('Review totals keep the same perspective as live play without mutating the archive', () => {
  const duel = Object.freeze([2, 3])
  assert.equal(scores({ seat: 0 }, duel), '2 – 3')
  assert.equal(scores({ seat: 1 }, duel), '3 – 2')
  assert.equal(scores({ seat: 1, coop: true }, duel), 2)
  assert.equal(scores({ seat: 0, mode: 'solo' }, duel), 2)
  assert.equal(scores({ seat: 1 }, [3, 4, 2]), '3 – 4 – 2')
  assert.equal(scores({ seat: 1 }, [0, 0]), '0 – 0')
})
