// Traverse *every* legal sequence of human decisions against the original
// archived policies. Check the browser's evidence after each public bid
// and after every possible opposing hand reveal. No server is required.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from './doubt-evolve.js'
import { hands } from './doubt-game.js'
import { notes, readClaim } from '../public/dice-study.js'

const archive = JSON.parse(readFileSync(new URL('../docs/checks/bluff-lab.json', import.meta.url)))
const rules = [424331, 931553].map((seed) => {
  const record = archive.holdout.results.find((r) => r.seed === seed)
  return compile(record.archive[record.champion])
})
const count = { challenges: 0, claims: 0, reveals: 0 }
const fresh = new Map()
const changed = [0, 0]
const total = (list) => list.reduce((sum, h) => sum + h.ways, 0)
const reveal = (roll) => 'Revealed 1 1 1 / ' + roll + '  ·  Ivory scores'

// The same first exchange can leave either style alone, or both.
// Add a second exchange compatible with both to change who opens.
for (const [roll, books] of [
  ['1 2 3', [0, 1]],
  ['1 1 2', [0]],
  ['2 2 3', [1]],
]) {
  for (const us of [true, false]) {
    const prefix = [2, 8, 13, 0, ...(us ? [7, 0] : [])]
    const log = [...(us ? ['Revealed 2 3 4 / 1 1 1  ·  Masked rival scores'] : []), reveal(roll)]
    const worlds = hands.flatMap((h, i) => books.map((book) => ({ ...h, i, book })))
    function finish(hidden, bids) {
      const calls = [...prefix, ...bids, 0]
      for (const [i, set] of Map.groupBy(hidden, (h) => h.i)) {
        const page = notes({ study: { calls }, log: [reveal(hands[i].dice.join(' ')), ...log] })
        assert.deepEqual(
          page.possible,
          set.map((h) => h.book),
        )
        count.reveals++
      }
      count.challenges++
    }
    function player(hidden, bids) {
      const last = bids.at(-1) || 0
      if (last) {
        const face = 1 + ((last - 1) % 6)
        // No other property of the human roll affects the success of
        // challenging this claim. Cover each possible amount of support.
        for (let k = 0; k <= 3; k++) {
          const strip = [0, 1, 2].map((i) => ({ text: i < k ? face : face === 1 ? 6 : 1 }))
          const shown = { study: { calls: [...prefix, ...bids] }, log, play: true, strip }
          const honest = hidden.filter((h) => h.count[face] + k >= Math.ceil(last / 6))
          const key = [us, ...bids, k].join(',')
          const expected = { total: total(hidden), honest: total(honest) }
          if (books.length === 2) fresh.set(key, expected)
          assert.deepEqual(readClaim(shown), expected)
          const forgotten = readClaim(shown, true)
          assert.deepEqual(forgotten, fresh.get(key))
          // At the start of round two, count how often the evidence
          // changes the chance of a successful challenge. The number of
          // ordered rolls with k dice of a given face is C(3,k) * 5^(3-k).
          if (
            !us &&
            bids.length === 1 &&
            books.length === 1 &&
            forgotten.honest * expected.total !== expected.honest * forgotten.total
          ) {
            changed[books[0]] += expected.total * [125, 75, 15, 1][k]
          }
          count.claims++
        }
        finish(hidden, bids)
      }
      for (let r = last + 1; r <= 36; r++) opponent(hidden, [...bids, r])
    }
    function opponent(hidden, bids) {
      const last = bids.at(-1) || 0
      const replies = Map.groupBy(hidden, (h) => rules[h.book][h.i * 37 + last])
      for (const [r, group] of replies)
        if (r) player(group, [...bids, r])
        else finish(group, bids)
    }
    if (us) player(worlds, [])
    else opponent(worlds, [])
  }
}
assert.deepEqual(count, { challenges: 60231, claims: 24168, reveals: 167434 })
assert.deepEqual(changed, [27600, 30300])
console.log({ ...count, changed })
