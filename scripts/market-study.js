// Run from a clean checkout with node scripts/market-study.js --count=2000.
// The first experiment visits the policy tree, the second uses actual tables.
import assert from 'node:assert/strict'
import { auctionGame } from '../public/gold.js'
import { start, play, bot } from '../server/games.js'
import { quote } from '../server/market.js'
import { marketPolicy } from '../server/bots-market.js'
import { options, stream } from './bot-tools.js'

function model(cap, closing = 0, boost = 2, live = false) {
  const solve = auctionGame(3)
  const cache = new Map()
  function position(days, lead, a, b) {
    if (!days) return { v: Math.sign(lead) }
    const key = [days, lead, a, b].join('/')
    if (cache.has(key)) return cache.get(key)
    const next = [],
      change = []
    for (const x of quote)
      for (const y of quote) {
        const take = +(a > 0 && x === 2),
          other = +(b > 0 && y === 2)
        const margin = take && y === 9 ? 11 : other && x === 9 ? -11 : x - y
        change.push(margin / 11)
        next.push(
          position(days - 1, lead + margin * (days <= closing ? boost : 1), a - take, b - other),
        )
      }
    const matrix = next.map((n) => n.v)
    const p = [0, 0, 0]
    const v = solve(matrix, 3, 3, p)
    if (Math.max(...matrix) - Math.min(...matrix) < 1e-12) solve(change, 3, 3, p)
    if (!a && !b) p.splice(0, 3, 0, 0, 1)
    if (live) {
      const plan = marketPolicy(days, lead, a, b)
      assert(Math.abs(plan.v - v) < 1e-8)
      p.splice(0, 3, ...plan.p)
    }
    const out = { p, v, days, lead, a, b, next }
    cache.set(key, out)
    return out
  }
  const root = position(9, 0, cap, cap)
  const spend = [0, 0, 0]
  let draw = 0,
    mixed = 0,
    locked = 0,
    carry = 0
  const mass = new Map([[root, 1]])
  for (let n = 9; n > 0; n--)
    for (const [s, w] of mass) {
      if (s.days !== n) continue
      if (Math.max(...s.p) < 0.9999999) mixed += w
      const other = position(n, -s.lead, s.b, s.a).p
      if (n === 1) {
        if (s.next.every((x) => x.v === s.next[0].v)) locked += w
        if (s.a > 0) carry += w
      }
      for (let i = 0; i < 3; i++) {
        const wi = w * s.p[i]
        spend[i] += wi / 9
        if (!wi) continue
        for (let j = 0; j < 3; j++) {
          const next = s.next[3 * i + j]
          const p = wi * other[j]
          if (n === 1) {
            if (!next.v) draw += p
          } else mass.set(next, (mass.get(next) || 0) + p)
        }
      }
    }
  return { cap, closing, boost, states: cache.size, opening: root.p, spend, draw, mixed, locked, carry }
}
const count = Number(options().count ?? 2000)
assert(Number.isInteger(count) && count > 0)
for (const spec of [[0], [1], [2], [3], [4], [9], [3, 1, 2, true], [3, 3], [3, 1, 3], [3, 3, 3]])
  console.log(JSON.stringify(model(...spec), (_, x) => (typeof x === 'number' ? +x.toFixed(6) : x)))

const old = Math.random
for (const policy of ['expert', 'house', 'nine', 'five', 'hunt', 'random', 'legacy']) {
  const scores = [0, 0, 0],
    choices = [0, 0, 0],
    pay = [0, 0]
  let caught = 0,
    spent = 0
  try {
    for (let k = 0; k < count; k++) {
      const seed = 827471 + k
      Math.random = stream(seed)
      const s = start('stock')
      if (policy === 'legacy') delete s.warrants
      const expert = k % 2
      const opponent = 1 - expert
      for (let day = 0; day < 9; day++) {
        const p = s.prices[day % 3]
        const i = bot(s, expert, 'expert')
        let j
        switch (policy) {
          case 'nine':
            j = String(p.indexOf(9))
            break
          case 'five':
            j = String(p.indexOf(5))
            break
          case 'hunt':
            j = String(p.indexOf(s.warrants[opponent] ? 2 : 9))
            break
          case 'random':
            j = String(Math.floor(Math.random() * 3))
            break
          default:
            j = bot(s, opponent, policy === 'legacy' ? 'expert' : policy)
        }
        choices[quote.indexOf(p[i])]++
        assert(play(s, expert, i) && play(s, opponent, j), String(seed))
        spent += s.ruling.spent?.[expert] ?? 0
        caught += +(s.ruling.gain[expert] === 11)
      }
      assert(s.over)
      scores[1 + Math.sign(s.score[expert] - s.score[opponent])]++
      pay[0] += s.score[expert]
      pay[1] += s.score[opponent]
    }
  } finally {
    Math.random = old
  }
  console.log(JSON.stringify({ policy, count, scores, choices, pay, spent, caught }))
}
