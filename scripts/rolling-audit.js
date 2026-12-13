// Walk every pair of paths on the retained boards. The row and column
// policies are called from their own seats. A best response sees their
// frequencies and chooses before any actual direction is revealed.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { cubeDeals } from '../server/cube-deals.js'
import { courseMoves, dieCodes, rollGain, rollHouseDepth, rollPlan } from '../public/rolling.js'

const blend = (a, b, p) => p * a + (1 - p) * b
const mean = (xs) => xs.reduce((x, y) => x + y, 0) / xs.length
const near = (a, b) => Math.abs(a - b) < 1e-10
function payoff([a, b, c, d], p, q) {
  if (p == null) return Math.max(blend(a, b, q), blend(c, d, q))
  if (q == null) return Math.min(blend(a, c, p), blend(b, d, p))
  return blend(blend(a, b, q), blend(c, d, q), p)
}

// The lower envelope of the two columns reaches its maximum at
// an endpoint or where the two lines cross.
function envelope(m) {
  const [a, b, c, d] = m
  const p = (d - c) / (a - b - c + d)
  const base = Math.max(Math.min(a, b), Math.min(c, d))
  return p > 0 && p < 1 ? Math.max(base, payoff(m, p, null)) : base
}

function replicate(rows, cols, t) {
  if (rows === 1) t.push(...t)
  if (cols === 1) return [t[0], t[0], t[1], t[1]]
  return t
}

function greedy(moves, gold) {
  if (moves.length === 1) return 1
  const [x, y] = moves.map((m) => m.top * (gold.includes(m.at) ? 2 : 1))
  return x === y ? 0.5 : Number(x > y)
}

const roles = ['Expert', 'House', 'Relaxed']
const pairs = [
  [0, 0],
  [0, 1],
  [1, 0],
  [0, 2],
  [2, 0],
  [1, 2],
  [2, 1],
  [0, 3],
  [3, 0],
  [1, 3],
  [3, 1],
  [2, 3],
  [3, 2],
]
export function pathAudit(deals = cubeDeals, depth = rollHouseDepth) {
  let positions = 0,
    leaves = 0,
    worstError = 0
  const byStep = Array(8).fill(0),
    roots = []
  function walk(course, lead) {
    const { at, dice, gold } = course
    if (at[0] === 24) {
      leaves++
      const point = (1 + Math.sign(lead)) / 2
      return {
        scores: pairs.map(() => point),
        tie: Number(lead === 0),
        protectedA: Number(lead >= 0),
        protectedB: Number(lead > 0),
      }
    }
    const step = (at[0] % 5) + Math.floor(at[0] / 5)
    positions++
    byStep[step]++
    const row = courseMoves(course),
      col = courseMoves(course, 1)
    const children = []
    for (const a of row)
      for (const b of col) {
        const dest = [a.at, b.at]
        const [x, y] = rollGain(dest, [a.top, b.top], gold)
        children.push(walk({ at: dest, dice: [a.code, b.code], gold }, lead + x - y))
      }
    const tree = replicate(row.length, col.length, children)
    const flip = { at: [at[1], at[0]], dice: [dice[1], dice[0]], gold }
    const first = rollPlan(course, lead),
      other = rollPlan(flip, -lead)
    const gp = greedy(row, gold),
      gq = greedy(col, gold)
    // Relaxed chooses uniformly 40% of the time, otherwise by the
    // immediate face, counting the double and ignoring an interception.
    const rowRate = [first.p, rollPlan(course, lead, depth).p, row.length === 1 ? 1 : 0.2 + 0.6 * gp]
    const colRate = [other.p, rollPlan(flip, -lead, depth).p, col.length === 1 ? 1 : 0.2 + 0.6 * gq]
    assert(near(first.p, other.q) && near(first.q, other.p))
    const scores = pairs.map(([i, j], k) =>
      payoff(
        tree.map((t) => t.scores[k]),
        rowRate[i],
        colRate[j],
      ),
    )
    const tie = payoff(
      tree.map((t) => t.tie),
      first.p,
      other.p,
    )
    const protectedA = envelope(tree.map((t) => t.protectedA))
    const protectedB = envelope(tree.map((t) => t.protectedB))
    const target = (1 + first.value) / 2
    // The two bounds let one party best respond at every future
    // decision. They must both meet the live solution at every history.
    for (const value of [scores[0], scores[7], scores[8], (1 - other.value) / 2])
      worstError = Math.max(worstError, Math.abs(value - target))
    assert(worstError < 1e-10)
    if (!step) {
      const m = tree.map((t) => t.scores[0])
      const known = (p) => [payoff(m, p ?? gp, null), 1 - payoff(m, null, p ?? gq)]
      const winTie = [protectedA, 1 - protectedB]
      roots.push({ dice, gold, m, greedy: known(), fairCoin: known(0.5), winTie, scores, tie })
    }
    return { scores, tie, protectedA, protectedB }
  }
  for (const [a, b, x, y] of deals) walk({ at: [0, 0], dice: [x, y], gold: [a, b] }, 0)
  const points = (i) => mean(roots.map((t) => (t.scores[i] + 1 - t.scores[i + 1]) / 2))
  const lines = {}
  for (const [name, i] of [
    ['Expert vs House', 1],
    ['Expert vs Relaxed', 3],
    ['House vs Relaxed', 5],
  ])
    lines[name] = points(i)
  for (const [j, name] of roles.entries()) lines[name + ' vs best response'] = points(7 + 2 * j)
  const openings = {}
  for (const key of ['greedy', 'fairCoin', 'winTie']) {
    const a = roots.flatMap((r) => r[key])
    openings[key] = {
      mean: mean(a),
      min: Math.min(...a),
      max: Math.max(...a),
      zero: a.filter((p) => near(p, 0)).length,
      half: a.filter((p) => near(p, 0.5)).length,
    }
  }
  const maximum = openings.winTie.max
  const example = roots.find((r) => r.winTie.some((p) => near(p, maximum)))
  return {
    positions,
    leaves,
    byStep,
    worstError,
    lines,
    draw: mean(roots.map((r) => r.tie)),
    openings,
    example: { gold: example.gold, dice: example.dice, winTie: example.winTie },
  }
}

// In the simplest alternating variant a single shared die pays only
// the person who moved it. Include every starting orientation.
function alternating(k, d) {
  if (k === 24) return 0
  const choices = courseMoves({ at: [k], dice: [d] })
  return Math.max(...choices.map((c) => c.top - alternating(c.at, c.code)))
}
function relative([a, b, c, d]) {
  const low = Math.max(Math.min(a, b), Math.min(c, d))
  const high = Math.min(Math.max(a, c), Math.max(b, d))
  if (near(low, high))
    return near(Math.min(a, b), Math.min(c, d)) ? 0.5 : Number(Math.min(a, b) > Math.min(c, d))
  return (d - c) / (a - b - c + d)
}

export function compareMeetings() {
  const result = { sharedDraws: dieCodes.filter((d) => alternating(0, d) === 0).length }
  for (const meeting of ['separate', 'cancel', 'higher', 'lower']) {
    let pairs = 0,
      close = 0,
      level = 0,
      mixed = 0,
      draw = 0
    function step(x, y, lead) {
      if (x.at === 24) return [Math.sign(lead), Number(lead === 0), false]
      const children = []
      for (const a of x.next)
        for (const b of y.next) {
          let gain = a.top - b.top
          if (a.at === b.at && meeting !== 'separate') {
            const value = Math.sign(gain) * (a.top + b.top)
            gain = meeting === 'cancel' ? 0 : meeting === 'higher' ? value : -value
          }
          children.push(step(a, b, lead + gain))
        }
      const tree = replicate(x.next.length, y.next.length, children)
      const matrix = tree.map((t) => t[0])
      const [a, b, c, d] = matrix
      const p = relative(matrix),
        q = relative([-a, -c, -b, -d])
      const strict =
        Math.min(Math.max(a, c), Math.max(b, d)) - Math.max(Math.min(a, b), Math.min(c, d)) > 1e-10
      return [
        envelope(matrix),
        payoff(
          tree.map((t) => t[1]),
          p,
          q,
        ),
        strict,
      ]
    }
    for (const x of dieCodes)
      for (const y of dieCodes) {
        if (x >= y) continue
        const at0 = (code) => ({ at: 0, next: courseMoves({ at: [0], dice: [code] }) })
        const [v, t, s] = step(at0(x), at0(y), 0)
        pairs++
        if (near(v, 0)) level++
        if (Math.abs(v) > 0.1 + 1e-10) continue
        close++
        draw += t
        mixed += Number(s)
      }
    result[meeting] = { pairs, level, close, mixed, draw: draw / close }
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const analysis = pathAudit()
  assert.equal(analysis.positions, 8641 * cubeDeals.length)
  assert.equal(analysis.leaves, 4900 * cubeDeals.length)
  const depths = process.argv.includes('--depths')
    ? Object.fromEntries(
        [2, 4, 6].map((d) => [
          d,
          d === rollHouseDepth ? analysis.lines : pathAudit(cubeDeals, d).lines,
        ]),
      )
    : undefined
  console.log(JSON.stringify({ analysis, comparisons: compareMeetings(), depths }, null, 2))
}
