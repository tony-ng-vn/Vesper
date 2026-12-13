// Closed, independent calculations for the strategic register.
// Run with node scripts/table-values.js. No saved players, clocks or network.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, view, play } from '../server/games.js'
import { trio } from '../public/scoring.js'

const range = (n) => Array.from({ length: n }, (_, i) => i)
function sealed(s, a, b) {
  assert(play(s, 0, String(a)) && play(s, 1, String(b)))
}

export function oracleValue() {
  // Legal witness against every private number. Three median questions
  // leave three numbers. Guess them in a uniform random permutation.
  const finish = [0, 0, 0]
  for (let target = 1; target <= 24; target++) {
    const s = start('oracle')
    s.secret = [target, target]
    for (let j = 0; j < 6; j++) {
      const i = s.turn
      const notes = view(s, 1 - i).log.slice()
      assert(play(s, i, 'q0'))
      assert.deepEqual(view(s, 1 - i).log, notes)
      assert.equal(s.possible[i].length, 24 >> (1 + Math.floor(j / 2)))
    }
    const options = s.possible[0]
    assert.deepEqual(options, s.possible[1])
    assert(options.includes(target))
    for (const a of options)
      for (const b of options)
        if (a !== b) {
          const order = [a, b, options.find((x) => x !== a && x !== b)]
          finish[order.indexOf(target)]++
        }
  }
  assert.deepEqual(finish, [48, 48, 48])
  // Upper bound a rival by allowing *any* binary split. Against this
  // witness, remaining alive only changes the current turn. Correct on
  // turn t beats one, two or three equally likely rival finish times.
  const turns = [4, 5, 6]
  function bound(weight) {
    const memo = new Map()
    function cover(n, t) {
      if (!n || t > 6) return 0
      const key = 25 * t + n
      if (memo.has(key)) return memo.get(key)
      let value = weight(t) + cover(n - 1, t + 1)
      for (let a = 1; a <= Math.floor(n / 2); a++)
        value = Math.max(value, cover(a, t + 1) + cover(n - a, t + 1))
      memo.set(key, value)
      return value
    }
    return cover(24, 1)
  }
  const first = (t) => turns.filter((x) => t <= x).length
  const second = (t) => turns.filter((x) => t < x).length
  const guarantees = [bound(first), bound(second)]
  // Equal private rounds, ties worth half. This is an offline house rule.
  const equal = bound((t) => first(t) + second(t))
  assert.equal(guarantees[0] + guarantees[1], 24 * 3)
  assert.equal(equal, 24 * 3)
  return { first: guarantees[0] / 72, second: guarantees[1] / 72, equal: equal / 144 }
}

export function twentyValue() {
  // Exact fixed-point arithmetic. At most 21 uniform draws per seat.
  const unit = 10n ** 42n
  function average(fn) {
    let sum = 0n
    for (let i = 1; i <= 10; i++) sum += fn(i)
    assert.equal(sum % 10n, 0n)
    return sum / 10n
  }
  const open = [],
    holds = []
  for (let a = 21; a >= 0; a--) {
    const reply = []
    for (let b = 21; b >= 0; b--) {
      const bank = BigInt(Math.sign(a - b)) * unit
      const roll = average((i) => (b + i > 21 ? (a ? unit : 0n) : reply[b + i]))
      reply[b] = b === 21 || (b > 0 && bank <= roll) ? bank : roll
    }
    const take = average((i) => (a + i > 21 ? -unit : open[a + i]))
    const stop = a === 21 || (a > 0 && reply[0] >= take)
    if (stop) holds.unshift(a)
    open[a] = stop ? reply[0] : take
  }
  return { holds, margin: String(open[0]), score: Number(open[0] + unit) / Number(2n * unit) }
}

export function cubeValue() {
  const paths = []
  function visit(s, route) {
    if (s.turn === 1) {
      for (const move of route) assert(play(s, 1, move))
      assert.equal(s.winner, -1)
      paths.push({
        route: route.map((v, i) => (v - (route[i - 1] ?? 0) === 1 ? 'R' : 'D')).join(''),
        score: s.score[0],
      })
      return
    }
    for (const { id } of view(s, 0).actions) {
      const next = structuredClone(s)
      assert(play(next, 0, id))
      visit(next, [...route, id])
    }
  }
  // Restore the archived solo course used by the opening study.
  const s = start('cube')
  delete s.course
  s.turn = 0
  s.pos = 0
  s.faces = [1, 2, 3]
  visit(s, [])
  assert.equal(paths.length, 70)
  const best = Math.max(...paths.map((p) => p.score))
  return {
    paths: paths.length,
    best,
    optimal: paths.filter((p) => p.score === best).map((p) => p.route),
  }
}

export function diceValue() {
  // Every ordered throw of four fair dice. Discarding to maximize the
  // published ranking wins or ties in every case in which any discard can.
  const counts = new Map()
  let unique = 0
  for (let code = 0; code < 6 ** 4; code++) {
    const hand = range(4).map((k) => 1 + (Math.floor(code / 6 ** k) % 6))
    const pay = hand.map((_, k) => trio(hand.filter((_, j) => j !== k)))
    const best = Math.max(...pay)
    if (pay.filter((x) => x === best).length === 1) unique++
    counts.set(best, (counts.get(best) ?? 0) + 1)
  }
  const tie = [...counts.values()].reduce((n, c) => n + c * c, 0)
  const single = tie / 6 ** 8
  const win = (1 - single) / 2
  const draw = single ** 5 + 20 * win ** 2 * single ** 3 + 30 * win ** 4 * single
  return { hands: 6 ** 4, unique, tie, roundDraw: single, matchDraw: draw }
}

export function covenantValue() {
  // Enumerate all possible realized paths, including paths produced by
  // contingent promises. This does not count the number of policies.
  let paths = 0
  for (let a = 0; a < 64; a++)
    for (let b = 0; b < 64; b++) {
      const s = start('pact')
      let extra = 0
      for (let j = 0; j < 6; j++) {
        const x = (a >> j) & 1,
          y = (b >> j) & 1
        sealed(s, x, y)
        extra += x - y
      }
      assert.equal(s.score[0] - s.score[1], 5 * extra)
      assert.equal(s.winner, extra === 0 ? -1 : Number(extra < 0))
      paths++
    }
  return { paths }
}

export function tickerValue() {
  // Against a fresh uniform rival action, all three initial actions
  // induce the same margin law. Once the prices are public, picking nine
  // maximizes today's margin against every rival choice.
  const rails = [
    [2, 5, 9],
    [2, 9, 5],
    [5, 2, 9],
    [5, 9, 2],
    [9, 2, 5],
    [9, 5, 2],
  ]
  const law = [[], [], []]
  for (const p of rails)
    for (let b = 0; b < 3; b++) {
      const outcomes = []
      for (let a = 0; a < 3; a++) {
        const s = start('stock')
        delete s.warrants // The original hidden-price game, still supported in saved matches.
        s.prices = [p, p, p]
        sealed(s, a, b)
        const delta = s.score[0] - s.score[1]
        outcomes.push(delta)
        law[a].push(delta)
      }
      assert.equal(outcomes[p.indexOf(9)], Math.max(...outcomes))
    }
  for (const values of law) values.sort((x, y) => x - y)
  assert.deepEqual(law[0], law[1])
  assert.deepEqual(law[0], law[2])
  let ties = 0
  for (const x of law[0]) for (const y of law[0]) for (const z of law[0]) if (x + y + z === 0) ties++
  return { law: law[0], ties, total: 18 ** 3 }
}

export function crownSwing() {
  const s = start('crown', ['North', 'South', 'West'])
  s.pots = [3, 5, -4, 4, -2, 1, 2]
  const commit = (state, row) => row.forEach((rank, seat) => assert(play(state, seat, String(rank))))
  for (const row of [
    [7, 4, 5],
    [4, 7, 4],
    [1, 2, 3],
    [3, 3, 2],
    [2, 1, 7],
  ])
    commit(s, row)
  assert.deepEqual(s.score, [7, 7, 0])
  assert(s.score[2] + s.pots.slice(5).reduce((n, v) => n + Math.abs(v), 0) < s.score[0])
  // The guaranteed loser can change the winner for these *fixed* opposing
  // orders. None of the three players can see any rival's unresolved card.
  return [
    [6, 1],
    [1, 6],
  ].map(([a, b]) => {
    const state = structuredClone(s)
    commit(state, [6, 5, a])
    commit(state, [5, 6, b])
    assert(state.over)
    return { order: [a, b], winner: state.winner, score: state.score }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const fn of [
    oracleValue,
    twentyValue,
    cubeValue,
    diceValue,
    covenantValue,
    tickerValue,
    crownSwing,
  ])
    console.log(fn.name, fn())
