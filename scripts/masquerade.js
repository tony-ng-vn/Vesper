// Bayesian backward induction and policy checks for the six-round Masquerade.
// The Keeper sees the true seal. A resident declaration is drawn before
// either lock. A human message has no assumed probability of being true.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, play, view } from '../server/games.js'
import { signalTruth, seals } from '../public/seals.js'
import { forecastPolicy, guardedSeal, sealPlan } from '../server/bots-veil.js'

const signs = [0, 1, 2]
const plans = []
for (const a of signs) for (const b of signs) for (const c of signs) plans.push([a, b, c])
const mean = (p, f) => p.reduce((v, w, i) => v + w * f(i), 0)
const close = (a, b) => assert(Math.abs(a - b) < 1e-9, a + ' vs ' + b)
const entry = (t, x, y) => (t === x ? 3 : -1) - Number(x === y)
const distribution = (q) => [q, (1 - q) / 2, (1 - q) / 2]
const truth = (mask, round) => (mask & (1 << ((round - 1) % 2)) ? signalTruth : 1 / 3)

export function checkSeals() {
  let seen = 0
  for (const spy of [0, 1])
    for (const t of signs)
      for (const x of signs)
        for (const y of signs)
          for (const first of [0, 1]) {
            const s = start('veil')
            s.round = 2 - spy
            s.seal = t
            s.botSeats = [true, true]
            s.declaration = 0
            const moves = spy ? [y, x] : [x, y]
            assert.equal(view(s, spy).declaration, 0)
            const before = structuredClone(view(s, 1 - first))
            assert(play(s, first, String(moves[first])))
            assert.equal(s.recalled, undefined)
            assert.deepEqual(view(s, 1 - first), before)
            assert(play(s, 1 - first, String(moves[1 - first])))
            assert.equal(s.score[spy] - s.score[1 - spy], entry(t, x, y))
            assert.deepEqual(s.recalled, [[...moves, 0, t]])
            seen++
          }
  return seen
}

// Probe the strategy from the outside. The two guarantees use all 27
// informed Keeper responses and all three pure Spy replies. This check
// does not assume symmetry of either player.
function returns(asSpy, mix, prob, pay) {
  const row = (x, plan) => mean(prob, (t) => pay[entry(t, x, plan[t])])
  return asSpy
    ? plans.map((plan) => mean(mix, (x) => row(x, plan)))
    : signs.map((x) => -mean(prob, (t) => mean(mix[t], (y) => pay[entry(t, x, y)])))
}
const floor = (...args) => Math.min(...returns(...args))

// Positive utility is good for the active Spy. Exchanging roles negates
// the score difference and the value after each action pair.
export function solveMasquerade(rates = [signalTruth, signalTruth], secondSpy = 'mixed') {
  const memo = new Map()
  function solve(round, d) {
    const key = round + '/' + d
    if (memo.has(key)) return memo.get(key)
    const q = rates[1 - (round % 2)],
      prob = distribution(q)
    const margin = (delta) => (round === 6 ? Math.sign(d + delta) : -solve(round + 1, -d - delta).value)
    const pay = { 3: margin(3), 2: margin(2), '-1': margin(-1), '-2': margin(-2) }
    const state = forecastPolicy(q, pay)
    close(state.value, floor(true, state.spy, prob, pay))
    close(-state.value, floor(false, state.keeper, prob, pay))
    if (round % 2 === 1 && secondSpy !== 'mixed') {
      state.spy = secondSpy === 'uniform' ? distribution(1 / 3) : [1, 0, 0]
      state.value = floor(true, state.spy, prob, pay)
    }
    memo.set(key, state)
    return state
  }
  const root = solve(1, 0)
  return { first: (1 - root.value) / 2, root, states: memo.size, solve }
}

// A credit is in win-minus-loss units. For each public state, feasible
// same-role history tally and test balance, compare the plan with each
// pure reply. Check the credit update in expectation over the actual
// information set. The proof for arbitrary balances is in MASQUERADE.md.
export function checkCredit() {
  let states = 0,
    decisions = 0,
    replies = 0
  for (let mask = 0; mask <= 3; mask++) {
    let leads = new Set([0])
    for (let round = 1; round <= 6; round++) {
      const next = new Set()
      const prob = distribution(truth(mask, round))
      for (const d of leads) {
        states++
        const root = sealPlan(mask, round, d)
        const pay = {}
        for (const x of [3, 2, -1, -2]) {
          next.add(-d - x)
          pay[x] = round === 6 ? Math.sign(d + x) : -sealPlan(mask, round + 1, -d - x).value
        }
        close(root.value, floor(true, root.spy, prob, pay))
        close(-root.value, floor(false, root.keeper, prob, pay))
        const count = Math.floor((round - 1) / 2)
        for (let a = 0; a <= count; a++)
          for (let b = 0; b <= count - a; b++) {
            const history = [a, b, count - a - b]
            for (const seat of [0, 1])
              for (const balance of [0, 0.001, 0.03, 0.1, 0.3, 1, 2]) {
                decisions++
                const asSpy = round % 2 === seat
                const value = asSpy ? root.value : -root.value
                const policy = guardedSeal(mask, round, d, seat, history, balance)
                for (const row of asSpy ? [policy.weights] : policy.weights) {
                  close(
                    row.reduce((a, b) => a + b),
                    1,
                  )
                  assert(row.every((p) => p >= 0 && p <= 1))
                }
                const values = returns(asSpy, policy.weights, prob, pay)
                close(Math.min(...values), policy.floor)
                assert(policy.floor + balance >= value - 1e-9)
                for (const [k, outcome] of values.entries()) {
                  replies++
                  const remaining = asSpy
                    ? mean(prob, (t) => policy.remaining(plans[k][t], t))
                    : policy.remaining(k)
                  close(remaining, balance + outcome - value)
                }
              }
          }
      }
      leads = next
    }
  }
  return { states, decisions, replies }
}

// The first Keeper does not yet know whether the other seat will have a
// generated claim. Bound the actual initial mix with the correct later
// values. The policy discards first-round credit if its assumption changes.
export function guaranteed(mask, seat) {
  const asSpy = seat === 1
  const { weights } = guardedSeal(mask | 2, 1, 0, seat, [0, 0, 0], 0)
  const { beliefs, pay } = sealPlan(mask, 1, 0)
  return (1 + floor(asSpy, weights, beliefs, pay)) / 2
}

// Original Expert added independent uniform noise to all three frequencies.
// Integrate a choice's probability of beating both others, conditional on
// its noise. On each interval this product of two CDFs is at most quadratic.
function noisy(values, width) {
  return values.map((v, i) => {
    const other = values.filter((_, j) => j !== i)
    const beats = (x) => other.reduce((p, y) => p * Math.max(0, Math.min(1, (v + x - y) / width)), 1)
    const splits = other.flatMap((y) => [y - v, y - v + width]).filter((x) => x > 0 && x < width)
    const xs = [0, ...splits.sort((a, b) => a - b), width]
    let total = 0
    for (let j = 1; j < xs.length; j++) {
      const a = xs[j - 1],
        b = xs[j]
      total += ((b - a) * (beats(a) + 4 * beats((a + b) / 2) + beats(b))) / 6
    }
    return total / width
  })
}

// Best response to the original Expert at seat, including its adaptation
// to the counter's earlier public actions. The counter never learns a
// current seal in the Spy role. It knows the fixed signal schedule.
export function historicalCounter(mask, seat) {
  const memo = new Map()
  function visit(round, d, history) {
    if (round === 7) return d > 0 ? 1 : d === 0 ? 0.5 : 0
    const key = round + '/' + d + '/' + history.join(',')
    if (memo.has(key)) return memo.get(key).value
    const spy = round % 2,
      targetSpy = spy === seat
    const offset = targetSpy ? 0 : 3
    const next = signs.map((y) => {
      const record = history.slice()
      record[y + offset]++
      return Object.fromEntries(
        [3, 2, -1, -2].map((delta) => [
          delta,
          visit(round + 1, d + (targetSpy ? delta : -delta), record),
        ]),
      )
    })
    const n = history.slice(offset, offset + 3)
    const base = noisy(
      n.map((x) => (targetSpy ? -x : x)),
      1.35,
    )
    close(
      base.reduce((a, b) => a + b),
      1,
    )
    const claims = mask & (1 << (1 - spy)) ? signs : [-1]
    const moves = {}
    let total = 0
    for (const claim of claims) {
      const prob = signs.map((x) =>
        claim === -1 ? 1 / 3 : claim === x ? signalTruth : (1 - signalTruth) / 2,
      )
      const weights = claim === -1 ? base : base.map((p, i) => p * 0.08 + (i === claim ? 0.92 : 0))
      const best = (values, t) => {
        const value = Math.min(...values)
        moves[claim + '/' + t] = values.indexOf(value)
        return value
      }
      if (targetSpy) {
        total += mean(prob, (t) =>
          best(
            signs.map((y) => mean(weights, (x) => next[y][entry(t, x, y)])),
            t,
          ),
        )
      } else {
        total += best(
          signs.map((x) => mean(prob, (t) => mean(weights, (y) => next[x][entry(t, x, y)]))),
          -1,
        )
      }
    }
    const value = total / claims.length
    memo.set(key, { value, moves })
    return value
  }
  const points = visit(1, 0, [0, 0, 0, 0, 0, 0])
  function act(v, prior) {
    assert.equal(v.seat, 1 - seat)
    const history = [0, 0, 0, 0, 0, 0]
    for (const [j, row] of prior.entries()) history[((j + 1) % 2 === seat ? 0 : 3) + row[v.seat]]++
    const d = v.score[seat] - v.score[1 - seat]
    const { moves } = memo.get(v.round + '/' + d + '/' + history.join(','))
    const visible = seals.findIndex((name) => v.hint.includes('True seal ' + name))
    return String(moves[(v.declaration ?? -1) + '/' + visible])
  }
  return { points, states: memo.size, act }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Checked payoffs', checkSeals())
  console.log('Checked credits', checkCredit())
  for (const mask of [3, 0, 1, 2]) {
    const rates = [truth(mask, 1), truth(mask, 2)]
    const { first, root, states, solve } = solveMasquerade(rates)
    const old = [0, 1].map((seat) => historicalCounter(mask, seat).points)
    const security = [0, 1].map((seat) => guaranteed(mask, seat))
    console.log({
      rates,
      first,
      states,
      follow: root.spy[0],
      tieOnSix: solve(6, 0).spy[0],
      old,
      security,
    })
  }
  for (const rule of ['follow', 'uniform']) {
    const { first } = solveMasquerade(undefined, rule)
    console.log({ first, secondSpy: rule })
  }
  console.log('Single round margin', forecastPolicy(signalTruth, { 3: 3, 2: 2, '-1': -1, '-2': -2 }))
}
