// Enumerate every visible target and pair menu. No saved matches, hidden
// observations, or random rollouts are used by this calculation.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { formulaPlan } from '../public/deduction.js'
import {
  formulaChart,
  formulaHandIndex,
  formulaRank,
  threeDigitHands,
  handRank,
} from '../public/formula-pairs.js'
import { responses, solveOffers, stakes } from '../server/formula-strategy.js'
import { options } from './bot-tools.js'

// Verify every arithmetic rank against a positional expression search.
// The repeated pair can already be in the hand, so deduplicate first.
export function verifyRanks() {
  const seen = new Set()
  for (const { hand } of threeDigitHands)
    for (let d = 0; d < 10; d++) {
      const cards = (d ? [...hand, d, d] : hand.slice()).sort()
      const key = cards.join('')
      if (seen.has(key)) continue
      seen.add(key)
      for (let t = 11; t <= 47; t++) {
        const proof = {}
        const hint = 'Target ' + t + '  ·  Total —  ·  0 of ' + cards.length
        assert(Number.isInteger(formulaPlan(hint, cards, true, proof)))
        assert.equal(formulaRank(t, proof.value, proof.digits), handRank(cards, t))
      }
    }
  return seen.size * 37
}

// These policies were found by rounding approximate solutions. Each line
// names the sorted hands that take the ones. Direct integer checks below
// establish an equilibrium for each specified deal and score, independently
// of the search procedure or the histogram evaluator.
const takeOnes = (line) => new Set(line.split(' '))
const tied32 = takeOnes('348 358 448 458 477 478 479 489 499')
const tied37 = takeOnes(
  '239 248 249 256 259 266 267 349 356 359 366 367 368 389 449 456 457 459 ' +
    '466 469 488 489 499 556 557 559 566 569 577 666 667 668 669 677 678 689',
)
const leader37 = new Set([
  ...tied37,
  ...takeOnes('136 149 166 226 234 257 333 358 458 479 558 567 578 588 589 679'),
])
const trailer37 = takeOnes('249 266 349 366 449 459 466 469 489 499 566 666 667 668 669')

function verifyDeal(target, mine, rival, margin = 0) {
  const { base, left, right } = formulaChart(target, 1, 4)
  const keys = threeDigitHands.map(({ hand }) => hand.join(''))
  assert.equal(keys.filter((k) => mine.has(k)).length, mine.size)
  const strategy = keys.map((k) => rival.has(k))
  function choices(i, first) {
    const outcomes = [0, 0, 0]
    for (const [j, { weight }] of threeDigitHands.entries()) {
      const block = strategy[j] === first
      const my = block ? base[i] : first ? left[i] : right[i]
      const their = block ? base[j] : first ? right[j] : left[j]
      outcomes[Math.sign(my - their) + 1] += weight
    }
    return outcomes
  }
  // A leader gains nothing by winning the final round instead of tying
  // it. A trailer gains nothing by tying the round instead of losing it.
  const value = ([wins, , losses]) => (margin > 0 ? -losses : margin < 0 ? wins : wins - losses)
  let total = 0,
    pickOnes = 0
  for (const [i, { weight }] of threeDigitHands.entries()) {
    const first = mine.has(keys[i])
    const chosen = value(choices(i, first)),
      alternative = value(choices(i, !first))
    assert(chosen >= alternative, keys[i] + ' at target ' + target + ' margin ' + margin)
    total += weight * chosen
    if (first) pickOnes += weight
  }
  if (margin === 0) assert.equal(total, 0)
  function sample(cards) {
    const i = formulaHandIndex(cards)
    return { ones: choices(i, true), fours: choices(i, false) }
  }
  return { pickOnes, total, sample }
}

export function exactDeal() {
  const { pickOnes, sample } = verifyDeal(32, tied32, tied32)
  return { pickOnes, fives: sample([5, 5, 5]), six: sample([5, 5, 6]) }
}

export function lastPoint() {
  const tied = verifyDeal(37, tied37, tied37)
  const ahead = verifyDeal(37, leader37, trailer37, 1)
  const behind = verifyDeal(37, trailer37, leader37, -1)
  assert.equal(ahead.total, -behind.total)
  const cards = [5, 7, 8]
  return { tied: tied.sample(cards), ahead: ahead.sample(cards), behind: behind.sample(cards) }
}

function average(a, b) {
  return a.reduce((s, w, i) => s + w * b[i], 0)
}
function greedy({ left, right }) {
  return left.map((v, i) => 0.5 + 0.5 * Math.sign(right[i] - v))
}
function score(chart, p, q) {
  const h = responses(chart)
  const total = () =>
    chart.weights.reduce((s, w, j) => s + w * (p[j] * h.a[j] + (1 - p[j]) * h.b[j]), 0)
  h.against(q, 1, 0)
  const win = total()
  h.against(q, 0, 1)
  const loss = -total()
  return [win, 1 - win - loss, loss]
}

function trial(chart) {
  const { weights: w, left, right } = chart
  const { p, high, low } = solveOffers(chart)
  const greedyMix = greedy(chart)
  const random = w.map(() => 0.5)
  const h = responses(chart)
  h.against(random)
  const againstRandom = h.value() / 2
  h.against(greedyMix)
  const againstGreedy = h.value() / 2
  h.against(p)
  let reverse = 0
  for (const [i, weight] of w.entries()) {
    const delta = h.a[i] - h.b[i]
    if (Math.abs(delta) > 1e-6 && Math.sign(delta) === Math.sign(left[i] - right[i])) reverse += weight
  }
  const first = average(w, p)
  return {
    tie: score(chart, p, p)[1],
    collision: first * first + (1 - first) ** 2,
    againstRandom,
    againstGreedy,
    reverse,
    gap: high - low,
  }
}
function mean(rows) {
  const output = {}
  for (const key of Object.keys(rows[0]))
    output[key] = rows.reduce((s, r) => s + r[key], 0) / rows.length
  return output
}

// Sanity-check alternative rule sets under the same policy procedure.
// The four-digit hand has 495 sorted types. Collapse identical payoff
// triples before applying the same 128 iterations to each deal.
function alternatives(kind) {
  const hands = []
  function deal(n, hand = [], run = 0, weight = n === 4 ? 24 : 6) {
    if (!n) {
      hands.push({ hand, weight: weight / 9 ** hand.length })
      return
    }
    for (let k = hand.at(-1) || 1; k <= 9; k++) {
      const m = hand.at(-1) === k ? run + 1 : 1
      deal(n - 1, [...hand, k], m, weight / m)
    }
  }
  deal(kind === 'four' ? 4 : 3)
  const bonus = (x) => (kind === 'single' || kind === 'four' ? [x] : [x, x])
  const rank = (cards, t) => {
    const r = handRank(cards, t)
    return kind === 'distance' ? Math.floor(r / 3) : r
  }
  const rows = []
  for (let t = 11; t <= 47; t++) {
    const tables = Array.from({ length: 10 }, (_, k) =>
      hands.map(({ hand }) => rank(k ? [...hand, ...bonus(k)] : hand, t)),
    )
    for (let x = 1; x <= 8; x++)
      for (let y = x + 1; y <= 9; y++) {
        const types = new Map()
        const base = [],
          left = [],
          right = [],
          weights = []
        for (let j = 0; j < hands.length; j++) {
          const k = tables[0][j] * 65536 + tables[x][j] * 256 + tables[y][j]
          if (!types.has(k)) {
            types.set(k, base.length)
            base.push(tables[0][j])
            left.push(tables[x][j])
            right.push(tables[y][j])
            weights.push(0)
          }
          weights[types.get(k)] += hands[j].weight
        }
        rows.push(trial({ base, left, right, weights }))
      }
  }
  return mean(rows)
}

function seat(table, policy, round, margin) {
  if (policy !== 'expert') return table[policy]
  if (!margin || Math.abs(margin) > 1) return table.tied
  const lookup = round === 3 ? table.last : table.second
  return margin > 0 ? lookup.p : lookup.q
}

// The opponent uses a fixed policy at each publicly visible score.
// For every possible private hand take its better claim against that
// distribution, then average over deals. Improving an arithmetic rank
// cannot hurt when the continuation values are monotone in the lead.
function counter(tables, rival) {
  let next = (margin) => 0.5 + 0.5 * Math.sign(margin)
  for (let round = 3; round >= 1; round--) {
    const values = {}
    for (let d = 1 - round; d < round; d++) {
      const current = next(d)
      const win = next(d + 1) - current
      const loss = current - next(d - 1)
      assert(win >= -1e-10 && loss >= -1e-10)
      let sum = 0
      for (const t of tables) {
        const h = responses(t.chart)
        h.against(seat(t, rival, round, -d), win, loss)
        sum += h.value()
      }
      values[d] = current + sum / tables.length
    }
    next = (d) => values[d]
  }
  return next(0)
}

function matches(tables, a, b) {
  let probability = new Map([[0, 1]])
  for (let round = 1; round <= 3; round++) {
    const after = new Map()
    for (const [d, mass] of probability) {
      const tally = [0, 0, 0]
      for (const row of tables) {
        const p = seat(row, a, round, d)
        const q = seat(row, b, round, -d)
        const results = score(row.chart, p, q)
        for (let i = 0; i < 3; i++) tally[i] += results[i]
      }
      for (let i = 0; i < 3; i++) {
        const margin = d + 1 - i
        after.set(margin, (after.get(margin) || 0) + (mass * tally[i]) / tables.length)
      }
    }
    probability = after
  }
  let points = 0
  const result = [0, 0, 0]
  for (const [d, p] of probability) {
    points += p * (0.5 + 0.5 * Math.sign(d))
    result[1 - Math.sign(d)] += p
  }
  return { result, points }
}

export function study() {
  const tables = [],
    regular = [],
    cost = []
  for (let t = 11; t <= 47; t++)
    for (let x = 1; x <= 8; x++)
      for (let y = x + 1; y <= 9; y++) {
        const chart = formulaChart(t, x, y)
        const tied = solveOffers(chart).p
        regular.push(trial(chart))
        const last = solveOffers(chart, 0, 1)
        const second = solveOffers(chart, stakes(2, 1), 1)
        tables.push({
          chart,
          tied,
          last,
          second,
          greedy: greedy(chart),
          random: chart.weights.map(() => 0.5),
        })
        cost.push({ lossMin: -last.high, lossMax: -last.low })
      }
  const bounds = mean(cost)
  const approx = stakes(2, 1) / (1 + stakes(2, 1))
  assert(approx >= bounds.lossMin && approx <= bounds.lossMax)
  const report = {}
  for (const policy of ['expert', 'greedy', 'random']) {
    report[policy] = { versus: matches(tables, 'expert', policy), bestCounter: counter(tables, policy) }
  }
  return { publicDeals: tables.length, oneRound: mean(regular), bounds, opponent: report }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Arithmetic checks', verifyRanks())
  console.log('Tied at 32', exactDeal())
  console.log('One point at 37', lastPoint())
  console.log(JSON.stringify(study(), null, 2))
  if (options().alternatives)
    for (const kind of ['four', 'single', 'distance', 'pairs']) console.log(kind, alternatives(kind))
}
