// Exact coverage of three puzzle families. All deals in this program are
// synthetic. No replay, private seat or competitor profile is needed.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { knightCounts } from '../public/knight.js'
import { start, play, view, bot } from '../server/games.js'
import { formulaPlan } from '../public/deduction.js'

const range = (n) => Array.from({ length: n }, (_, k) => k)
const targets = range(37).map((k) => k + 11)

// Build the integer totals attainable by each subset. Appending one digit
// to an already completed prefix enforces the dealer's left-to-right rule.
export function bankable(hand) {
  assert(hand.length === 5 && hand.every((k) => Number.isInteger(k) && k > 0 && k <= 9))
  const totals = range(32).map(() => new Set())
  const reached = range(6).map(() => new Set())
  for (let mask = 1; mask < 32; mask++) {
    let length = 0
    for (let rest = mask; rest; rest &= rest - 1) {
      length++
      const bit = rest & -rest
      const digit = hand[31 - Math.clz32(bit)]
      if (mask === bit) totals[mask].add(digit)
      for (const prev of totals[mask ^ bit]) {
        totals[mask].add(prev + digit)
        totals[mask].add(prev - digit)
        totals[mask].add(prev * digit)
      }
    }
    if (length >= 3) for (const n of totals[mask]) reached[length].add(n)
  }
  return targets.map((target) => {
    let error = Infinity,
      digits
    for (let length = 3; length <= 5; length++) {
      const hits = reached[length]
      for (let delta = 0; delta < error; delta++) {
        if (hits.has(target - delta) || hits.has(target + delta)) {
          error = delta
          digits = length
        }
      }
    }
    return { target, error, digits }
  })
}

export function arithmeticStudy(verify = false) {
  let multisets = 0,
    hands = 0
  const counts = targets.map(() => new Map())
  const short = targets.map(() => new Map())
  const lengthCounts = [0, 0, 0]
  const exactLengthCounts = [0, 0, 0]
  // Repetitions divide the 5! permutations of each sorted hand.
  function extend(hand = [], weight = 120, run = 0) {
    if (hand.length === 5) {
      assert(Number.isInteger(weight))
      hands += weight
      multisets++
      for (const { target, error, digits } of bankable(hand)) {
        const tally = counts[target - 11]
        tally.set(error, (tally.get(error) || 0) + weight)
        const byLength = short[target - 11]
        const key = error * 10 + digits
        byLength.set(key, (byLength.get(key) || 0) + weight)
        lengthCounts[digits - 3] += weight
        if (!error) exactLengthCounts[digits - 3] += weight
        if (verify) {
          const proof = {}
          const first = formulaPlan('Target ' + target + '  ·  Total —', hand, true, proof)
          assert(Number.isInteger(first))
          assert.equal(Math.abs(proof.value - target), error)
          const parts = proof.line.split(' ')
          assert.equal(parts.length, 2 * digits - 1)
          assert.equal(hand[first], Number(parts[0]))
          const left = hand.slice()
          let value = 0
          for (let j = 0; j < parts.length; j += 2) {
            const digit = Number(parts[j])
            const index = left.indexOf(digit)
            assert(index >= 0)
            left.splice(index, 1)
            const op = j ? parts[j - 1] : '+'
            assert(['+', '−', '×'].includes(op))
            value = op === '+' ? value + digit : op === '−' ? value - digit : value * digit
          }
          assert.equal(value, proof.value)
        }
      }
      return
    }
    for (let x = hand.at(-1) || 1; x <= 9; x++) {
      const repeated = hand.at(-1) === x ? run + 1 : 1
      extend([...hand, x], weight / repeated, repeated)
    }
  }
  extend()
  assert.equal(hands, 9 ** 5)
  assert.equal(multisets, 1287)
  let ties = 0,
    hits = 0
  const difficulty = targets
    .map((target) => {
      const tally = counts[target - 11]
      const exact = tally.get(0) || 0
      hits += exact
      let total = 0
      for (const n of tally.values()) {
        total += n
        ties += n * n
      }
      assert.equal(total, hands)
      return { target, exact }
    })
    .sort((a, b) => a.exact - b.exact)
  // Both seats get the same target and independent hands. Count matches
  // with three tied rounds, or one draw and one win for each seat.
  const rounds = hands * hands * 37
  const match = (p) => p * p * p + 6 * p * ((1 - p) / 2) ** 2
  let shortTies = 0
  for (const tally of short) for (const n of tally.values()) shortTies += n * n
  return {
    hands,
    multisets,
    hits,
    lengthCounts,
    exactLengthCounts,
    hardest: difficulty[0],
    easiest: difficulty.at(-1),
    rounds,
    ties,
    roundDraw: ties / rounds,
    matchDraw: match(ties / rounds),
    fewerDigitsBreakTies: {
      ties: shortTies,
      roundDraw: shortTies / rounds,
      matchDraw: match(shortTies / rounds),
    },
  }
}

const cells = range(25)
const leaps = cells.map((k) =>
  cells.filter((j) => ((k % 5) - (j % 5)) ** 2 + (Math.floor(k / 5) - Math.floor(j / 5)) ** 2 === 5),
)

// The independent walk below visits each successful sequence. Record
// the number of times we see each continuation of one example prefix
// per (visited set, head). Distinct prefixes can reach the same position.
function replay(path, states) {
  const s = start('tour')
  let occupied = 0,
    last = 0
  for (const k of path) {
    const key = occupied * 25 + last
    const prefix = s.b.join()
    if (!states.has(key)) {
      const v = view(s, 0)
      const counts = knightCounts(v.cells.map((c) => c.text))
      const legal = new Set(v.actions.map((a) => +a.id))
      for (const j of cells) assert.equal(counts[j] != null, legal.has(j))
      assert(counts[+bot(s, 0)] > 0)
      states.set(key, { counts, prefix, expected: cells.map(() => 0) })
    }
    const row = states.get(key)
    if (row.prefix === prefix) row.expected[k]++
    assert(play(s, 0, String(k)))
    occupied |= 1 << k
    last = k
  }
  assert(s.over)
  assert.equal(s.winner, 0)
}

// Directed tours distinguish the starting endpoint. Reflection and rotation
// are intentionally counted separately. Minority-colour starts cannot win.
export function tourStudy(verify = false) {
  const states = new Map()
  const starts = cells.map(() => 0)
  const next = cells.map(() => cells.map(() => 0))
  const path = []
  const ends = cells.map(() => cells.map(() => 0))
  let tours = 0
  function visit(k, mask) {
    path.push(k)
    if (path.length === 25) {
      tours++
      starts[path[0]]++
      next[path[0]][path[1]]++
      ends[path[0]][k]++
      if (verify) replay(path, states)
    } else for (const j of leaps[k]) if (!(mask & (1 << j))) visit(j, mask | (1 << j))
    path.pop()
  }
  for (let k = 0; k < 25; k += 2) visit(k, 1 << k)
  for (const a of cells) for (const b of cells) assert.equal(ends[a][b], ends[b][a])
  const deadReplies = []
  for (const k of cells)
    if (starts[k]) for (const j of leaps[k]) if (!next[k][j]) deadReplies.push([k, j])
  if (verify)
    for (const { counts, expected } of states.values()) {
      assert.deepEqual(
        counts.map((c) => c ?? 0),
        expected,
      )
    }
  return { starts, tours, deadReplies, ...(verify ? { verified: states.size } : {}) }
}

// Every one of the 9 * C(8,2) masks is equally likely. Count whether
// subtracting the two visible digits on a single line already suffices.
export function magicStudy() {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ]
  let masks = 0,
    one = 0,
    two = 0
  for (let q = 0; q < 9; q++)
    for (let a = 0; a < 9; a++)
      for (let b = a + 1; b < 9; b++) {
        if (q === a || q === b) continue
        masks++
        const direct = (target, dots) =>
          lines.some((line) => line.includes(target) && !dots.some((k) => line.includes(k)))
        if (direct(q, [a, b])) one++
        else if ((direct(a, [b, q]) && direct(q, [b])) || (direct(b, [a, q]) && direct(q, [a]))) two++
      }
  return { masks, one, two }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(arithmeticStudy(true))
  console.log(tourStudy(true))
  console.log(magicStudy())
}
