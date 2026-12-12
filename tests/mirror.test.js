import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, view, play } from '../server/games.js'
import { solveQuestion } from '../server/bots-puzzles.js'
import { lesson } from '../public/patterns.js'
import { withRandom } from './fixtures.js'

test('Looking Glass can break any reflected pair in any row, including repeated symbols', () => {
  const positions = new Set()
  let cases = 0
  for (let r = 0; r < 6; r++)
    for (let j = 0; j < 3; j++) {
      for (let glyph = 0; glyph < 8; glyph++)
        for (let alternative = 0; alternative < 7; alternative++) {
          // Every original row is a run of a single mark. Exhaust each possible
          // position and each different replacement, including the edge pairs.
          let call = 0
          const pairRoll = 1 + 3 * (r + 1)
          const s = withRandom(
            () => {
              const i = call++
              if (i === 0) return (r + 0.5) / 6
              if (i === pairRoll) return (j + 0.5) / 3
              if (i === pairRoll + 1) return (alternative + 0.5) / 7
              return (glyph + 0.5) / 8
            },
            () => start('mirror'),
          )
          const v = view(s, 0)
          const board = v.cells.map((c) => c.text)
          const differences = []
          for (let k = 0; k < 36; k++)
            if (k % 6 < 3 && board[k] !== board[k + 5 - 2 * (k % 6)]) differences.push(k)
          assert.deepEqual(differences, [6 * r + 2 - j])
          positions.add(differences[0])
          const answer = String(r + 1)
          assert.equal(s.answer, answer)
          assert.equal(String(solveQuestion(v)), answer)
          assert.equal(v.answer, undefined)
          const explanation = lesson('mirror', {
            before: { cells: board, hint: v.hint },
            after: { answer },
          })
          assert(explanation.includes('columns ' + (3 - j) + ' and ' + (4 + j)))
          if (!glyph && !alternative) {
            assert(play(s, 0, answer))
            assert(play(s, 1, String(((r + 1) % 6) + 1)))
            assert.deepEqual(s.score, [1, 0])
          }
          cases++
        }
    }
  assert.equal(positions.size, 18)
  assert.equal(cases, 1008)
})
