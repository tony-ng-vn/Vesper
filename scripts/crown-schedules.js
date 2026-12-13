// Offline. Two players can choose any allocation against two fixed
// bystanders. Compare a commitment before the deal with a decision
// made after the first public reveal. The sole objective is pieces.
import assert from 'node:assert/strict'
import { crownWinner } from '../public/scoring.js'
import { crownPlace } from '../public/programme.js'
import { start, play, view } from '../server/games.js'
import { base, signal } from './crown-signals.js'

const prizes = [-4, -2, 1, 2, 3, 4, 5]
const opener = prizes.indexOf(3)
const plans = []
function enumerate(prefix = '') {
  if (prefix.length === 7) plans.push(prefix)
  else for (let i = 1; i <= 7; i++) if (!prefix.includes(String(i))) enumerate(prefix + i)
}
enumerate()
const n = plans.length
assert.equal(n, 5040)
function score(table) {
  const points = [0, 0, 0, 0]
  for (const [k, prize] of prizes.entries()) {
    const seat = crownWinner(
      table.map((p) => p[k]),
      prize < 0,
    )
    if (seat >= 0) points[seat] += Math.abs(prize)
  }
  return { table, points, pieces: points.map((_, i) => crownPlace(points, i)) }
}

// Fill both directions in one pass. With at most 21 points per seat,
// four five-bit fields can be added without touching each other.
function fixedPair(bystanders) {
  const slots = prizes.map((value, k) =>
    Int32Array.from({ length: 64 }, (_, key) => {
      const who = crownWinner([key >> 3, key & 7, ...bystanders.map((p) => p[k])], value < 0)
      return who < 0 ? 0 : Math.abs(value) << (5 * who)
    }),
  )
  const rank = prizes.map((_, k) => Uint8Array.from(plans, (x) => Number(x[k])))
  const pieces = new Uint8Array(n * n)
  const high = new Uint8Array(n)
  const points = [0, 0, 0, 0]
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let packed = 0
      for (let k = 0; k < 7; k++) packed += slots[k][8 * rank[k][i] + rank[k][j]]
      for (let k = 0; k < 4; k++) points[k] = (packed >> (5 * k)) & 31
      const a = crownPlace(points, 0),
        b = crownPlace(points, 1)
      pieces[i * n + j] = a
      pieces[j * n + i] = b
      high[j] = Math.max(high[j], a)
      high[i] = Math.max(high[i], b)
    }
  }
  // Only after the focal players are mutual best replies do we allow
  // either bystander to change. Every alternative uses the same seven
  // ranks. Stop on the first strictly better award.
  function canImprove({ table, pieces }, seat) {
    if (pieces[seat] === 6) return false
    const alternatives = prizes.map((value, k) => {
      const cards = table.map((p) => p[k])
      return Int32Array.from({ length: 8 }, (_, r) => {
        cards[seat] = r
        const who = crownWinner(cards, value < 0)
        return who < 0 ? 0 : Math.abs(value) << (5 * who)
      })
    })
    for (let j = 0; j < n; j++) {
      let packed = 0
      for (let k = 0; k < 7; k++) packed += alternatives[k][rank[k][j]]
      for (let k = 0; k < 4; k++) points[k] = (packed >> (5 * k)) & 31
      if (crownPlace(points, seat) > pieces[seat]) return true
    }
    return false
  }
  const equilibria = { count: 0 }
  const resistant = {}
  let count = 0
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      if (pieces[i * n + j] !== high[j] || pieces[j * n + i] !== high[i]) continue
      const key = [Math.max(high[i], high[j]), Math.min(high[i], high[j])].join('-')
      const entry = score([plans[i], plans[j], ...bystanders])
      if (!canImprove(entry, 2) && !canImprove(entry, 3)) {
        equilibria.count++
        equilibria.first ??= entry
      }
      const row = (resistant[key] ??= {
        pairs: 0,
        identical: 0,
        example: entry,
      })
      row.pairs++
      row.identical += +(i === j)
      count++
    }
  const result = { bystanders, pairs: (n * (n + 1)) / 2, count, resistant, equilibria }
  return { result, pieces }
}

const bystanders = ['1234567', '1256347']
// A certificate found by complementary pivoting. Verify it with exact
// integers against every schedule, independently of the search.
const support = ['4132675', '3147562', '4165732', '3164572', '3157462']
const weights = [42, 6, 28, 7, 6]
const total = weights.reduce((a, b) => a + b)
const worlds = support.map((_, i) => i)
function checkMixture(pieces) {
  const payoff = support.map((opponent, k) => {
    const j = plans.indexOf(opponent)
    assert(j >= 0)
    return Uint16Array.from(plans, (own, i) => {
      const actual = score([own, opponent, ...bystanders]).pieces
      assert.equal(actual[0], pieces[n * i + j])
      assert.equal(actual[1], pieces[n * j + i])
      return actual[0] * weights[k]
    })
  })
  function best(indices, opening) {
    let value = -1,
      reply,
      ties = 0
    for (let i = 0; i < n; i++) {
      if (opening && plans[i][opener] !== opening) continue
      const x = indices.reduce((s, k) => s + payoff[k][i], 0)
      if (x > value) {
        value = x
        reply = plans[i]
        ties = 0
      }
      if (x === value) ties++
    }
    return { reply, value, ties }
  }
  const committed = best(worlds)
  for (const plan of support) {
    const i = plans.indexOf(plan)
    assert.equal(
      payoff.reduce((s, p) => s + p[i], 0),
      committed.value,
    )
  }

  // The player chooses an opening rank before the rival's rank is
  // revealed. After seeing that rank, choose one reply common to all
  // consistent plans. A hypothetical perfect signal after the opening
  // permits different replies even when the revealed rank is identical.
  const group = Object.groupBy(worlds, (k) => support[k][opener])
  const openings = {}
  for (const rank of '1234567') {
    const replies = {}
    let revealed = 0
    for (const [card, set] of Object.entries(group)) {
      const line = best(set, rank)
      replies[card] = line.reply
      revealed += line.value
    }
    const ceiling = worlds.reduce((s, k) => s + best([k], rank).value, 0)
    assert(revealed <= ceiling)
    openings[rank] = { revealed, ceiling, replies }
  }
  const bound = Math.max(...Object.values(openings).map((r) => r.ceiling))
  const chosen = '4'
  assert.equal(openings[chosen].revealed, bound)
  return { support, weights, total, committed, openings, chosen, bound }
}

function replay({ chosen, openings, bound }) {
  const replies = openings[chosen].replies
  const outcomes = support.map((rival) => score([replies[rival[opener]], rival, ...bystanders]))
  let tables = 0
  // Each permutation starting on +3 is a legal order. Reconstruct the
  // reply solely from the first revealed rival card, in the live dealer.
  for (const order of plans)
    if (Number(order[0]) === 1 + opener) {
      const rail = Array.from(order, (c) => Number(c) - 1)
      let pieces = 0
      for (const [k, rival] of support.entries()) {
        const state = start('crown', ['A', 'B', 'C', 'D'])
        state.pots = rail.map((i) => prizes[i])
        let mine
        for (const slot of rail) {
          const card = mine ? mine[slot] : chosen
          assert(play(state, 0, card))
          for (const [i, plan] of [rival, ...bystanders].entries())
            assert(play(state, i + 1, plan[slot]))
          if (!mine) {
            mine = replies[state.reveal.ranks[1]]
            assert.equal(mine[opener], chosen)
          }
        }
        assert(state.over)
        assert.deepEqual(state.score, outcomes[k].points)
        pieces += weights[k] * crownPlace(state.score, 0)
        tables++
      }
      assert.equal(pieces, bound)
    }
  assert.equal(tables, 3600)
  return { outcomes, tables }
}

// Reproduce the five lines through the dealer in all 720 legal orders.
// Even the fourth player's reply waits for the two opening ranks.
function verifySignals() {
  const expected = [
    [0, 4, 5, 0],
    [0, 3, 0, 6],
    [0, 2, 9, 0],
    [1, 3, 0, 0],
    [0, 7, 0, 1],
  ]
  let tables = 0
  for (const order of plans) {
    if (Number(order[0]) !== 1 + opener) continue
    const rail = Array.from(order, (digit) => Number(digit) - 1)
    for (const [line, result] of expected.entries()) {
      const state = start('crown', ['A', 'B', 'C', 'D'])
      state.pots = rail.map((slot) => prizes[slot])
      const mode = Math.min(3, line)
      for (const slot of rail) {
        for (const i of [0, 1, 2, 3]) {
          const prior = state.recalled || []
          const answer = i === 3 && line === 4 && prior[0]?.[0] === 4 && prior[0][1] === 6
          const bid = answer
            ? '2176453'[slot]
            : signal(view(state, i), prior, i, Boolean(mode & (1 << i)), 0)
          assert(play(state, i, bid))
        }
      }
      assert(state.over)
      assert.deepEqual(state.score, result)
      tables++
    }
  }
  assert.equal(tables, 3600)
  return { tables, points: expected }
}

const primary = fixedPair(bystanders)
assert.equal(primary.result.count, 0)
const mixed = checkMixture(primary.pieces)
const observed = replay(mixed)
const triangle = ['1234576', '1234756', '1237645']
const cycle = triangle.map((p, i) => score([p, triangle[(i + 1) % 3], ...bystanders]))
for (const row of cycle) assert(row.pieces[0] > row.pieces[1])
const other = fixedPair(['1256347', '2156473']).result
assert.equal(other.equilibria.count, 6912)
assert.deepEqual(other.equilibria.first.table, base)
const signals = verifySignals()
console.log(
  JSON.stringify(
    { prizes, schedules: n, fields: [primary.result, other], cycle, mixed, observed, signals },
    null,
    2,
  ),
)
