// Repeat an actual synthetic play-off without changing either entrant,
// the tournament or the permutation of lots. Check all original bids
// before replacing either player's stream. No service input.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { opalBuyer } from '../public/programme.js'
import { bot, play, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { firstSale } from '../server/opal.js'

export function repeatCuts(count) {
  assert(Number.isSafeInteger(count) && count > 0)
  const digest = createHash('sha256')
  const fields = {}
  function replay(initial, actual, players, random, seq, table) {
    const saved = Math.random
    const guest = players.findIndex((p) => !p.resident)
    const group = guest < 0 ? 'residents' : guest === 0 ? 'guestHigher' : 'guestLower'
    assert(initial.opalPriority && initial.id === 'gems' && initial.round === 1)
    const row = (fields[group] ??= {
      tables: 0,
      expected: 0,
      original: 0,
      high: Array(count).fill(0),
      tied: 0,
      empty: 0,
    })
    row.tables++
    row.expected += (1 + firstSale(initial.lots, 1).expected) / 2
    try {
      for (let trial = 0; trial <= count; trial++) {
        const s = structuredClone(initial)
        const streams = players.map((p) =>
          trial ? random('repeat', trial, seq, table, p.seed) : random('move', seq, table, p.seed),
        )
        while (!s.over)
          for (const i of [0, 1]) {
            Math.random = streams[i]
            const move = i === guest ? decide(view(s, i), 'expert', s.recalled) : bot(s, i)
            assert(play(s, i, move))
          }
        const buyer = opalBuyer(s.recalled)
        const high = Number(s.winner < 0 ? buyer !== 1 : s.winner === 0)
        digest.update(JSON.stringify([group, trial, s.lots, s.recalled, s.score, high]) + '\n')
        if (!trial) {
          assert.deepEqual(s.recalled, actual.recalled)
          assert.deepEqual(s.score, actual.score)
          assert.equal(s.winner, actual.winner)
          row.original += high
        } else {
          row.high[trial - 1] += high
          row.tied += Number(s.winner < 0)
          row.empty += Number(buyer < 0)
        }
      }
    } finally {
      Math.random = saved
    }
  }
  return { replay, results: () => ({ count, fields, hash: digest.digest('hex') }) }
}
