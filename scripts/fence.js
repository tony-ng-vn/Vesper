// Offline solution of the 3 × 3 Last Fence. No table is shipped or loaded
// by a player. Run with node scripts/fence.js (16 MiB of dynamic values).
import assert from 'node:assert/strict'
import { start, view, play } from '../server/games.js'
import { fenceMoves } from '../public/fence.js'
import { cellName } from '../public/patterns.js'

const first = view(start('fence'), 0)
const edges = first.actions.map((a) => +a.id)
assert.equal(edges.length, 24)
const distance = (a, b) => Math.abs((a % 7) - (b % 7)) + Math.abs(Math.floor(a / 7) - Math.floor(b / 7))
const boxes = first.cells.flatMap(({ text }, k) => (text === ' ' ? [k] : []))
assert.equal(boxes.length, 9)
const sides = boxes.map((k) => edges.filter((j) => distance(k, j) === 1))
const masks = sides.map((row) => row.reduce((m, j) => m | (1 << edges.indexOf(j)), 0))
const touching = edges.map((_, k) => masks.filter((m) => m & (1 << k)))
const left = Int32Array.from(touching, (row) => row[0])
const right = Int32Array.from(touching, (row) => row[1] ?? 0)
const inner = Int8Array.from(touching, (row) => row.length - 1)
const closures = (next, k) => Number(!(left[k] & next)) + (right[k] & next ? 0 : inner[k])

// Check all three or six surrounding sides for each possible edge through
// legal moves. The search below uses no scoreboard, history or seat ID.
let localChecks = 0
for (const [k, id] of edges.entries()) {
  const neighbors = edges.filter((j, t) => t !== k && (left[k] | right[k]) & (1 << t))
  assert([3, 6].includes(neighbors.length))
  for (let subset = 0; subset < 1 << neighbors.length; subset++) {
    const s = start('fence')
    for (const [t, j] of neighbors.entries()) if (subset & (1 << t)) assert(play(s, s.turn, String(j)))
    const seat = s.turn,
      score = s.score[seat]
    const next = view(s, seat).actions.reduce((m, a) => m | (1 << edges.indexOf(+a.id)), 0) ^ (1 << k)
    const gain = closures(next, k)
    assert(play(s, seat, String(id)))
    assert.equal(s.score[seat] - score, gain)
    assert.equal(s.turn, gain ? seat : 1 - seat)
    localChecks++
  }
}

const full = (1 << edges.length) - 1
const dp = new Int8Array(full + 1)
function value(mask, k) {
  const next = mask ^ (1 << k)
  const gain = closures(next, k)
  return gain ? gain + dp[next] : 0 - dp[next]
}
let transitions = 0
for (let mask = 1; mask <= full; mask++) {
  let best = -10
  for (let bits = mask; bits; bits &= bits - 1) {
    const k = 31 - Math.clz32(bits & -bits)
    best = Math.max(best, value(mask, k))
    transitions++
  }
  dp[mask] = best
}

// Play one optimal continuation per opening. Cross-check the smaller
// runtime solver against every alternative on each of these endgames.
let example,
  checks = 0
for (const [opening] of edges.entries()) {
  const s = start('fence'),
    line = []
  let mask = full
  while (mask) {
    const moves = view(s, s.turn).actions.map((a) => +a.id)
    assert.equal(
      mask,
      moves.reduce((m, j) => m | (1 << edges.indexOf(j)), 0),
    )
    if (moves.length <= 13)
      for (const choice of fenceMoves(moves)) {
        assert.equal(choice.net, value(mask, edges.indexOf(choice.id)))
        checks++
      }
    const k =
      mask === full
        ? opening
        : edges.findIndex((_, i) => mask & (1 << i) && value(mask, i) === dp[mask])
    assert.equal(value(mask, k), dp[mask])
    assert(play(s, s.turn, String(edges[k])))
    line.push(cellName(edges[k], 7))
    mask ^= 1 << k
  }
  assert(s.over)
  assert.deepEqual(s.score, [3, 6])
  assert.equal(s.winner, 1)
  example ??= line
}
console.log({
  localChecks,
  states: dp.length,
  transitions,
  openingMargins: edges.map((_, k) => value(full, k)),
  checks,
  example,
})
